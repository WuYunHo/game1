import { VoxelGrid, fillEllipsoid, type VoxelGeometryData } from './VoxelGrid';

/**
 * V7 Hi-Bit 3D Voxel Heroes & Enemy aligned with `assets/resources/art/*.png`
 * at fine 2x voxel resolution (V = 0.022):
 *   - True Nendoroid / chibi doll proportions: big wide mochi-round head (y = 23..51)
 *     paired with a compact, petite, cinched-waist doll body (y = 0..20) and visible slim neck (y = 20..22)
 *   - Clean physical 3D separation between hair and body: thin curved back hair curtain and
 *     outward-sweeping side locks maintain a clear multi-voxel air gap behind/around the neck,
 *     shoulders, arms, skirt, and cloaks so front/3/4/side/back silhouettes stay crisp and airy
 *   - Clean luminous face with soft rosy blush, big 5x8 rounded zero-sclera jewel-pill eyes,
 *     crisp 1-voxel spirited eyebrows, and sleek 1-voxel-depth bangs (no heavy AO brow shadows)
 *   - Weaponless RPG battle stance matching the 2D art (+X viewer-left raised fist, -X lowered)
 * Coordinate convention: front faces -Z, viewer's left = +X, viewer's right = -X, grounded at minPos.y = 0.
 */

const V_HD = 0.022;

const SKIN = '#ffece0';
const SKIN_SHADE = '#ecc2b0';
const SKIN_DEEP = '#d6a390';
const BLUSH_SOFT = '#ffd0c8';
const BLUSH_MID = '#ffafa8';
const WHITE = '#fafbff';
const WHITE_SHADE = '#d9dcef';

type PillEyePalette = {
    topDark: string;
    topMid: string;
    mid: string;
    bot: string;
    glow: string;
    brow: string;
};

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
        const steps = Math.max(2, Math.ceil(dist * 2.6));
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
        const steps = Math.max(2, Math.ceil(dist * 2.5));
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

/**
 * Petite chibi boots & short slim legs (y = 0..6).
 * Compact shoes (z = -3..+1) and narrow stance (cx = ±3) leave a crisp gap at x = 0.
 */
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
        sockCuff?: string;
        garterSide?: -1 | 1;
        garterColor?: string;
        leftFootZShift?: number;
        stanceX?: number;
    },
) {
    const legShade = opts.legShade ?? SKIN_SHADE;
    const stanceX = opts.stanceX ?? 3;
    for (const side of [-1, 1] as const) {
        const cx = side * stanceX;
        const zOff = side > 0 ? (opts.leftFootZShift ?? 0) : 0;
        // Dainty rounded boots (y = 0..3)
        for (let y = 0; y <= 3; y++) {
            for (let dx = -2; dx <= 2; dx++) {
                for (let z = -3; z <= 1; z++) {
                    if (Math.abs(dx) === 2 && (z === -3 || z === 1 || y === 3)) continue;
                    if (y === 3 && z === -3) continue;
                    // Keep x = 0 strictly open between left and right shoes
                    if (cx + dx === 0) continue;
                    let col = opts.bootMain;
                    if (y === 0) col = opts.sole;
                    else if (y === 3) col = opts.bootTop;
                    else if (z <= -2) col = opts.bootTop;
                    else if (z >= 1) col = opts.bootDark;
                    if (opts.laces && y >= 1 && y <= 2 && z === -2 && Math.abs(dx) <= 1 && (dx + y) % 2 === 0) {
                        col = opts.laces;
                    }
                    g.set(cx + dx, y, z + zOff, col);
                }
            }
        }
        if (opts.sideButton) {
            const ox = cx + side * 2;
            g.set(ox, 2, -1 + zOff, opts.sideButton);
        }
        if (opts.sockCuff) {
            for (let dx = -1; dx <= 1; dx++) {
                for (let z = -2; z <= 1; z++) {
                    if (Math.abs(dx) === 1 && (z === -2 || z === 1)) continue;
                    g.set(cx + dx, 3, z + zOff, z > zOff ? WHITE_SHADE : opts.sockCuff);
                    g.set(cx + dx, 4, z + zOff, z > zOff ? WHITE_SHADE : opts.sockCuff);
                }
            }
        }
        // Short slim chibi legs (y = 4..6)
        const legStartY = opts.sockCuff ? 5 : 4;
        for (let y = legStartY; y <= 6; y++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (let z = -1; z <= 1; z++) {
                    if (Math.abs(dx) === 1 && Math.abs(z) === 1) continue;
                    const isGarter = opts.garterSide === side && opts.garterColor && y === 5 && z <= 0;
                    const col = isGarter ? opts.garterColor! : z >= 1 ? legShade : opts.leg;
                    g.set(cx + dx, y, z + zOff, col);
                }
            }
        }
    }
}

/**
 * Dainty petite weaponless chibi arms & tiny rounded fists (y = 12..18).
 * Slim silhouette (r = 1.15..1.25) tucked neatly at the shoulders, leaving clear space before side hair.
 */
function sculptChibiArms(
    g: VoxelGrid,
    opts: {
        raisedSide?: -1 | 1;
        sleeveMain: string;
        sleeveShade: string;
        cuffColor: string;
        cuffBandColor?: string;
    },
) {
    const raisedSide = opts.raisedSide ?? 1; // +X viewer's left matches all 5 2D sprites
    for (const side of [-1, 1] as const) {
        const isRaised = side === raisedSide;
        const pts: readonly (readonly [number, number, number, number])[] = isRaised
            ? [
                [side * 4.8, 17.6, -0.4, 1.2],
                [side * 6.5, 16.2, -1.6, 1.25],
                [side * 7.5, 15.8, -3.2, 1.15],
            ]
            : [
                [side * 4.8, 17.4, -0.4, 1.2],
                [side * 6.2, 15.2, -1.3, 1.25],
                [side * 6.9, 13.4, -2.6, 1.15],
            ];
        paintTube(g, pts, (t, _x, _y, z) => {
            if (t > 0.72) return z > -2.2 ? WHITE_SHADE : opts.cuffColor;
            if (opts.cuffBandColor && t > 0.56) return opts.cuffBandColor;
            return z > 0.2 ? opts.sleeveShade : opts.sleeveMain;
        });
        const fx = isRaised ? side * 7.9 : side * 7.1;
        const fy = isRaised ? 16.0 : 12.7;
        const fz = isRaised ? -4.3 : -3.4;
        fillEllipsoid(g, fx, fy, fz, 1.25, 1.25, 1.25, (_x, y, z) => (
            y < fy - 0.5 || z > fz + 0.5 ? SKIN_SHADE : SKIN
        ));
    }
}

/**
 * BIG, WIDE, MOCHI-ROUND CHIBI HEAD & CLEAN LUMINOUS ANIME FACE (y = 23..49, face at z = -10).
 * - Visible recessed slim neck (y = 20..22) separates head cleanly from petite bodice
 * - Wide adorable mochi head (rx = 14.0, ry = 12.2, rz = 10.6) with soft curved cheeks
 * - Big 5x8 rounded zero-sclera jewel-pill eyes + crisp 1-voxel spirited inward eyebrows
 * - Clean porcelain cheeks with rosy anime blush (zero heavy AO shadowing)
 */
function sculptChibiHead(
    g: VoxelGrid,
    opts: {
        baseHair: string;
        hairShadow: string;
        leftEye: PillEyePalette;
        rightEye?: PillEyePalette;
        skin?: string;
    },
) {
    const skin = opts.skin ?? SKIN;
    const rightEye = opts.rightEye ?? opts.leftEye;

    // 1. Clean visible slim doll neck (y = 20..23) recessed cleanly beneath the rounded chin
    fillEllipsoid(g, 0, 21.5, -0.3, 2.5, 2.2, 2.3, (_x, y, z) => (
        y <= 20.5 || z > 0.8 ? SKIN_DEEP : SKIN_SHADE
    ));

    // 2. Big wide mochi-round chibi cranium (y = 24..48, rx = 14.0, ry = 12.2, rz = 10.6)
    fillEllipsoid(g, 0, 36.2, 0.0, 14.0, 12.2, 10.6, (x, y, z) => {
        if (z <= -2 && Math.abs(x) <= 12 && y >= 24 && y <= 43) {
            if (y <= 24 && Math.abs(x) >= 6) return SKIN_SHADE;
            return skin;
        }
        return z > 3 ? opts.hairShadow : opts.baseHair;
    });

    // 3. Softly curved, plump mochi face canvas (central z = -10, outer cheeks stepped gently to z = -9)
    for (let y = 24; y <= 41; y++) {
        const maxX =
            y === 24 ? 5 :
            y === 25 ? 8 :
            y === 26 ? 10 :
            y <= 37 ? 11 :
            y <= 40 ? 10 : 9;
        for (let x = -maxX; x <= maxX; x++) {
            const ax = Math.abs(x);
            const faceZ = ax >= 10 || (y <= 25 && ax >= 7) || (y === 24 && ax >= 4) ? -9 : -10;
            const blushCore = y === 26 && (ax === 8 || ax === 9);
            const blushHalo = (y === 26 && ax === 7) || (y === 27 && (ax === 8 || ax === 9)) || (y === 25 && ax === 7);
            const col = blushCore ? BLUSH_MID : blushHalo ? BLUSH_SOFT : skin;
            g.set(x, y, faceZ, col);
            if (faceZ === -9) {
                g.del(x, y, -10);
            } else {
                // Keep solid backing right behind flat face canvas
                g.set(x, y, -9, skin);
            }
            g.del(x, y, -11);
            g.del(x, y, -12);
        }
    }
    // Delicate rounded chin underside (gives crisp head-over-neck shadow)
    for (let x = -5; x <= 5; x++) {
        const ax = Math.abs(x);
        const zEnd = ax <= 3 ? -8 : -7;
        for (let z = zEnd; z <= -3; z++) {
            g.set(x, 23, z, z <= -7 ? SKIN_SHADE : SKIN_DEEP);
        }
    }

    // 4. Big luminous 5x8 rounded jewel-pill eyes (|x| = 4..8, y = 27..34) + crisp 1-voxel spirited brows
    for (const side of [-1, 1] as const) {
        const pal = side > 0 ? opts.leftEye : rightEye;
        for (let y = 27; y <= 34; y++) {
            const isCap = y === 34 || y === 27;
            const minDx = isCap ? 5 : 4;
            const maxDx = isCap ? 7 : 8;
            for (let dx = minDx; dx <= maxDx; dx++) {
                const x = side * dx;
                const isInner = dx >= 5 && dx <= 7;
                let col: string;
                let em = false;
                if (y === 34) {
                    col = pal.topDark;
                } else if (y === 33) {
                    col = isInner ? pal.topMid : pal.topDark;
                } else if (y === 32) {
                    col = isInner ? pal.topMid : pal.topDark;
                } else if (y === 31) {
                    col = isInner ? pal.mid : pal.topMid;
                } else if (y === 30) {
                    col = isInner ? pal.bot : pal.mid;
                } else if (y === 29) {
                    col = isInner ? pal.glow : pal.bot;
                    em = true;
                } else if (y === 28) {
                    col = isInner ? pal.glow : pal.bot;
                    em = true;
                } else {
                    col = pal.bot;
                    em = true;
                }
                g.set(x, y, -10, col, em);
                // Backing eye color at z = -9 (same downsample(2) Z-bucket as -10, invisible at 1x)
                // ensures 1/2 LOD preserves crisp dark upper pupils instead of losing majority vote to skin!
                g.set(x, y, -9, y >= 32 ? pal.topDark : y >= 30 ? pal.mid : col);
            }
        }
        // Consistent top-left (+X) pure-white anime catchlight (non-emissive so 1/2 LOD preserves dark upper pupil!)
        const specX = side > 0 ? 7 : -5;
        g.set(specX, 33, -10, '#ffffff');

        // Clean, thin (1-voxel) spirited inward-angled eyebrow right above each eye
        g.set(side * 8, 35, -10, pal.brow);
        g.set(side * 7, 35, -10, pal.brow);
        g.set(side * 6, 35, -10, pal.brow);
        g.set(side * 5, 34, -10, pal.brow);
        g.set(side * 4, 34, -10, pal.brow);
        g.set(side * 3, 34, -10, pal.brow);
    }
}

/**
 * SILKY WIDE CHIBI HAIR CROWN, SLEEK 1-VOXEL BANGS & CLEAR CHEEK-FRAMING LOCKS (y = 20..52).
 * - Smooth round crown dome (rx = 15.4, ry = 13.0) with cohesive anime angel-ring highlight
 * - Seamless back crown dome (no abrupt horizontal shading seam at y = 44)
 * - Bangs sit only 1 voxel proud at z = -11 to prevent ugly AO brow shadows
 * - Tapered cheek locks end cleanly at y >= 20, |x| >= 11.5 — 100% separated from shoulders & arms!
 */
function sculptChibiHairCrownAndBangs(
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
    const centerDipY = opts.bangCenterDipY ?? 32;
    const cheekTipY = Math.max(20, opts.cheekLockTipY ?? 21);

    // 1. Wide, silky rounded chibi crown dome (top y ≈ 51.5 + lift)
    fillEllipsoid(g, 0, 38.6 + lift * 0.45, 0.5, 15.4, 13.0 + lift * 0.55, 11.5, (x, y, z) => {
        if (z < -2 && y < 40 && Math.abs(x) <= 11) return null;
        if (z < -6 && y < 42 && Math.abs(x) <= 10) return null;
        // Subtle natural center/side part notch at the very top
        if (y >= 50 + lift && Math.abs(x - partX) <= 0 && z >= -3 && z <= 3) return null;
        if (y >= 48 + lift && Math.abs(x - partX) <= 1 && z >= -4 && z <= 4) return pal.shadow;

        // Smooth cohesive anime angel-ring highlight across the upper front/top crown
        const archY = 44.8 + lift - (x * x) * 0.025;
        const dyHalo = Math.abs(y - archY);
        const lockCluster = Math.sin(x * 0.56 + 0.3);
        if (dyHalo <= 1.25 && z <= 2 && z >= -9 && Math.abs(x) <= 12 && lockCluster > 0.15) {
            return dyHalo <= 0.65 && lockCluster > 0.48 ? pal.highlight : pal.light;
        }
        // Soft natural top dome highlight (smoothly wraps top without harsh back shelf)
        if (y >= 48 + lift && z <= 5) return pal.light;
        return pal.base;
    });

    // 2. Sleek 1-voxel-depth feathered front bangs (z = -11) — zero muddy AO shadows on face!
    const bangMaxYAt = (absX: number) => Math.round(47.2 + lift - absX * absX * 0.055);
    const isBangShine = (bx: number, y: number) => {
        const archY = 43.2 + lift - bx * bx * 0.030;
        const dy = Math.abs(y - archY);
        const cluster = Math.abs(bx) <= 1 || (Math.abs(bx) >= 4 && Math.abs(bx) <= 6) || Math.abs(bx) === 9;
        return cluster && dy <= 0.9;
    };

    // Center V-lock dipping softly between eyes
    const centerSpecs: readonly (readonly [number, number])[] = [
        [-2, centerDipY + 4],
        [-1, centerDipY + 2],
        [0, centerDipY],
        [1, centerDipY + 2],
        [2, centerDipY + 4],
    ];
    for (const [bx, minY] of centerSpecs) {
        const maxY = bangMaxYAt(Math.abs(bx));
        for (let y = minY; y <= maxY; y++) {
            const shine = isBangShine(bx, y);
            const col = y === minY ? pal.mid : shine ? pal.highlight : y >= maxY - 2 ? pal.light : pal.base;
            g.set(bx, y, -11, col);
        }
    }

    // Smooth arching brow locks & sweeping temple bangs (lifted slightly so spirited brows read crisply)
    for (const side of [-1, 1] as const) {
        const lockCols: readonly (readonly [number, number])[] = [
            [3, 39],
            [4, 38],
            [5, 38],
            [6, 38],
            [7, 39],
            [8, 37],
            [9, 34],
            [10, 31],
            [11, 28],
        ];
        for (const [dx, minY] of lockCols) {
            const x = side * dx;
            const maxY = bangMaxYAt(dx);
            const bz = dx >= 10 ? -10 : -11;
            for (let y = minY; y <= maxY; y++) {
                const shine = isBangShine(x, y);
                const col = y === minY ? pal.mid : shine ? pal.highlight : y >= maxY - 2 ? pal.light : pal.base;
                g.set(x, y, bz, col);
                if (dx >= 10 && y >= minY + 1) g.set(x, y, -9, pal.base);
            }
        }
    }

    // 3. Smooth temple side hair framing the wide mochi cheeks (y = 25..43, |x| = 11..14)
    for (const side of [-1, 1] as const) {
        for (let y = 25; y <= 43 + Math.floor(lift * 0.4); y++) {
            const t = Math.max(0, Math.min(1, (43 - y) / 18));
            const innerX = Math.round(10.8 + Math.sin(t * Math.PI * 0.68) * 1.4);
            const outerX = innerX + 3;
            for (let dx = innerX; dx <= outerX; dx++) {
                const domeCapY = Math.round(47.0 + lift * 0.6 - (dx - 8) * (dx - 8) * 0.14);
                if (y > domeCapY) continue;
                const x = side * dx;
                const zFront = dx <= innerX + 1 && y <= 40 ? -10 : -9;
                const zBack = -2;
                for (let z = zFront; z <= zBack; z++) {
                    if (dx === outerX && z === zFront) continue;
                    const archY = 42.6 + lift - dx * dx * 0.020;
                    const isShine = Math.abs(y - archY) <= 0.85 && z <= -7 && dx <= innerX + 1;
                    const col = isShine ? pal.highlight : z > -4 ? pal.shadow : pal.base;
                    g.set(x, y, z, col);
                }
            }
        }

        // Delicate tapered cheek-framing front lock ending clearly ABOVE & OUTSIDE shoulders/arms!
        const outDir = opts.sideCurlOutward ? 1 : 0.25;
        paintHairRibbon(
            g,
            [
                [side * 12.6, 30.5, -7.8, 1.7, 1.7, 1.6],
                [side * 12.8, 26.2, -7.6, 1.5, 1.5, 1.4],
                [side * (12.4 + outDir * 0.6), Math.round((26 + cheekTipY) * 0.5), -6.8, 1.25, 1.3, 1.2],
                [side * (12.2 + outDir * 1.6), cheekTipY, -6.0, 0.85, 0.9, 0.85],
            ],
            (t, _x, _y, z) => {
                if (opts.cheekInnerColor && t > 0.28) {
                    return t > 0.58 ? opts.cheekInnerColor : (opts.cheekInnerMidColor ?? opts.cheekInnerColor);
                }
                return t > 0.72 ? pal.tip : t > 0.42 ? pal.mid : z > -6.6 ? pal.shadow : pal.base;
            },
        );
    }
}

/**
 * PHYSICALLY SEPARATED, AIRY, LAYERED BACK HAIR & OUTWARD SIDE LOCKS!
 * - Below y = 26, the back hair curtain arches cleanly BACKWARD to z = +8.8..+12.8 (only ~3.4 voxels thick!),
 *   leaving a 3.5–6 voxel open air gap behind the neck (z<=2.2), bodice (z<=4.2), skirt (z<=5.0) & cloaks (z<=5.5)!
 * - Splits into 5 distinct scalloped, pointed anime hair locks at the bottom (no harsh zebra stripes or mid-back cracks).
 * - Outer side locks sweep cleanly OUTWARD (|x| = 13.5..18.5), framing the petite body with visible daylight!
 */
function sculptSeparatedBackHair(
    g: VoxelGrid,
    pal: HairPalette,
    opts: {
        bottomY?: number;
        sideFlare?: number;
        waveAmp?: number;
        skipOuterSideLocks?: boolean;
        shortBob?: boolean;
        backMinZ?: number;
    } = {},
) {
    // Option B: Short sleek rounded nape bob (used by twintail heroes like Axe)
    if (opts.shortBob) {
        for (let y = 24; y <= 38; y++) {
            const t = (38 - y) / 14;
            // Smooth spherical taper hugging the crown dome seamlessly at y = 38, ending crisply above collar
            const domeR = Math.sqrt(Math.max(0.12, 1 - ((y - 38.6) / 13.0) ** 2));
            const rx = Math.round(Math.max(10.5, 14.8 * Math.min(1, domeR + 0.14) - t * 2.2));
            const maxZ = Math.min(11.6, 11.4 * Math.min(1, domeR + 0.18) - t * 1.4);
            const minZ = Math.max(5.5, 6.2 + t * 1.6);
            for (let x = -rx; x <= rx; x++) {
                const ax = Math.abs(x);
                const nx = x / (rx + 0.5);
                // Soft scalloped wispy nape bob edge at y = 24..26
                const lockPeak = Math.cos(nx * Math.PI * 3.5) * 0.5 + 0.5;
                if (y < 24 + Math.round((1 - lockPeak) * 2.4)) continue;
                const localMaxZ = Math.round(maxZ * Math.sqrt(Math.max(0.22, 1 - nx * nx * 0.68)));
                const z0 = Math.round(minZ);
                for (let z = z0; z <= localMaxZ; z++) {
                    if (z < 7 && ax < 10) continue;
                    const isSubtleGroove = Math.cos(nx * Math.PI * 3.5) < -0.65 && y < 34;
                    const col = z < localMaxZ - 1
                        ? pal.shadow
                        : y <= 26
                            ? pal.mid
                            : isSubtleGroove
                                ? pal.mid
                                : pal.base;
                    g.set(x, y, z, col);
                }
            }
        }
        return;
    }

    const bottomY = opts.bottomY ?? 9;
    const flare = opts.sideFlare ?? 2.6;
    const waveAmp = opts.waveAmp ?? 0.85;
    const backMinZ = opts.backMinZ ?? 9.0;
    const spanY = Math.max(1, 41 - bottomY);

    const toneAt = (y: number, x: number, isOuterSurface: boolean, isSubtleShade: boolean): string => {
        const lockOffset = Math.sin(x * 0.40) * 1.2;
        const t = Math.max(0, Math.min(1, (41 - (y + lockOffset)) / spanY));
        if (!isOuterSurface) return t < 0.45 ? pal.deep : pal.shadow;
        if (isSubtleShade) return t < 0.45 ? pal.shadow : t < 0.75 ? pal.mid : pal.lower;
        if (t < 0.34) return pal.base;
        if (t < 0.56) return pal.mid;
        if (t < 0.78) return pal.lower;
        return t > 0.88 ? pal.tipGlow : pal.tip;
    };

    // 1. Sleek curved back hair shell blending TANGENT-SMOOTHLY out of the crown dome (y = 41) & floating behind body!
    for (let y = bottomY; y <= 41; y++) {
        const t = (41 - y) / spanY;
        const domeFactor = y > 35 ? Math.sqrt(Math.max(0.45, 1 - ((y - 38.6) / 13.0) ** 2)) : 1.0;
        const rx = Math.round((13.6 + Math.sin(t * Math.PI * 0.82) * flare) * (y > 35 ? Math.min(1, domeFactor + 0.04) : 1));

        // Smooth tangent sweep from spherical back skull (z = 11.4 at y=38) backward to separated curtain (z = 9.0..12.6)
        const detach = Math.max(0, Math.min(1, (35 - y) / 10));
        const smoothDetach = detach * detach * (3 - 2 * detach);
        const targetOuterZ = y > 35
            ? 0.5 + 11.3 * domeFactor
            : 11.6 + smoothDetach * 0.8 + Math.max(0, t - 0.55) * 0.9;
        const shellThick = 3.1 - Math.max(0, t - 0.72) * 3.6;

        for (let x = -rx; x <= rx; x++) {
            const ax = Math.abs(x);
            const nx = x / (rx + 0.5);

            // Split the bottom 6.5 voxels into 5 distinct gracefully tapered anime hair locks
            const lockWave = Math.cos(nx * Math.PI * 4.0) * 0.5 + 0.5;
            const lockBottomY = bottomY + Math.round((1 - lockWave) * 5.8 + (ax > rx - 2 ? 2.5 : 0));
            if (y < lockBottomY) continue;

            // Fade lock wave smoothly to 0 near upper crown (y = 35..41) so the back of the head stays silky smooth!
            const waveFade = Math.max(0, Math.min(1, (36 - y) / 7));
            const gentleContour = Math.cos(nx * Math.PI * 4.0 + Math.sin(t * Math.PI * 1.4) * 0.32) * waveAmp * waveFade;
            const edgeCurve = y >= 27
                ? Math.sqrt(Math.max(0.28, 1 - nx * nx * 0.58))
                : Math.sqrt(Math.max(0.66, 1 - nx * nx * 0.30));
            const outerZ = Math.min(13.4, targetOuterZ * edgeCurve + gentleContour);
            const minAllowedInner = y >= 27 ? 6.0 : backMinZ;
            const innerZ = Math.max(minAllowedInner, outerZ - Math.max(1.4, shellThick));

            const z0 = Math.round(innerZ);
            const z1 = Math.round(outerZ);
            const isSubtleValley = waveFade > 0.45 && Math.cos(nx * Math.PI * 4.0) < -0.72;

            for (let z = z0; z <= z1; z++) {
                if (y >= 28 && z < 8 && ax < 10) continue;
                const isOuter = z >= z1 - 1 || ax >= rx - 1;
                const col = toneAt(y, x, isOuter, isSubtleValley);
                g.set(x, y, z, col);
            }
        }
    }

    // 2. Separated flowing outer side locks curving gracefully BEHIND shoulders & OUTSIDE arms/skirt!
    // Sweeping back to z = 4.5..7.5 leaves a crisp open air gap in the 90° side profile AND front view!
    if (!opts.skipOuterSideLocks) {
        for (const side of [-1, 1] as const) {
            paintHairRibbon(
                g,
                [
                    [side * 14.0, 31.5, 3.2, 1.9, 2.1, 1.8],
                    [side * 15.8, 24.0, 5.2, 1.9, 2.0, 1.8],
                    [side * 15.2, 17.2, 6.4, 1.75, 1.85, 1.65],
                    [side * 17.2, 12.2, 6.4, 1.45, 1.55, 1.35],
                    [side * 18.6, bottomY + 1.0, 5.8, 0.95, 1.0, 0.9],
                ],
                (t, _x, y, z) => {
                    if (t < 0.28) return pal.base;
                    if (t < 0.55) return z > 6.8 ? pal.shadow : pal.mid;
                    if (t < 0.80) return pal.lower;
                    return y <= bottomY + 4 ? pal.tipGlow : pal.tip;
                },
            );
            // Secondary rear-side lock bridging smoothly toward the separated back curtain
            paintHairRibbon(
                g,
                [
                    [side * 13.4, 29.0, 7.2, 1.7, 1.9, 1.8],
                    [side * 14.8, 21.0, 8.6, 1.7, 1.8, 1.7],
                    [side * 15.6, 14.0, 9.0, 1.45, 1.55, 1.45],
                    [side * 14.4, bottomY + 1.2, 8.8, 0.95, 1.0, 0.9],
                ],
                (t, _x, _y, z) => (
                    t < 0.35 ? pal.shadow : t < 0.65 ? pal.mid : z > 9.4 ? pal.tip : pal.lower
                ),
            );
        }
    }
}

/**
 * V7 Hero 1: 大肥鱼 (`deepseek-fish.png`)
 * Big cute wide mochi chibi head + petite navy-and-fur sailor/winter doll dress + separated electric-cyan hair!
 */
export function buildFishGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const HAIR: HairPalette = {
        deep: '#131c4a',
        shadow: '#1b2b6b',
        base: '#284094',
        light: '#3e5ec4',
        highlight: '#7098f2',
        mid: '#1d68d6',
        lower: '#199af7',
        tip: '#2eceff',
        tipGlow: '#82f4ff',
    };
    const NAVY_DARK = '#121633';
    const NAVY = '#1c2452';
    const NAVY_HI = '#2b3878';
    const BOW_BLUE = '#1e76f2';
    const BOW_BLUE_HI = '#4db2ff';
    const GOLD = '#ffd452';
    const GOLD_SHADE = '#d49a2a';

    // 1. Petite dark navy boots with gold side buttons & short slim legs (y = 0..6)
    sculptChibiBoots(g, {
        sole: '#0d1026',
        bootDark: NAVY_DARK,
        bootMain: NAVY,
        bootTop: NAVY_HI,
        leg: SKIN,
        sideButton: GOLD,
        stanceX: 3,
    });

    // 2. Compact flared navy cloak framing the sides of the skirt (y = 5..15, sleek 1-voxel fur border, STRICTLY z <= 5.2!)
    for (let y = 5; y <= 15; y++) {
        const t = (y - 5) / 10;
        const maxX = Math.round(10.0 - t * 4.4);
        const minX = Math.round(6.2 - t * 2.8);
        const zBack = Math.round(5.2 - t * 1.4);
        const zFront = Math.round(-1.0 + t * 1.1);
        for (let x = -maxX; x <= maxX; x++) {
            const ax = Math.abs(x);
            const backLift = ax < 6 ? Math.round((1 - ax / 6) * 2.0) : 0;
            if (y < 5 + backLift) continue;
            for (let z = zFront; z <= zBack; z++) {
                if (z < 3 && ax < minX) continue;
                const nx = ax / (maxX + 0.5);
                const nz = (z - zFront) / Math.max(1, zBack - zFront);
                if (nx * nx * 0.72 + (1 - nz) * (1 - nz) * 0.55 > 1.0) continue;
                const isFurEdge = y === 5 + backLift || ax === maxX || (z === zFront && ax >= minX);
                const col = isFurEdge
                    ? (z > 2 ? WHITE_SHADE : WHITE)
                    : (z > 4 ? NAVY_DARK : (x + y) % 5 === 0 ? NAVY_HI : NAVY);
                g.set(x, y, z, col);
            }
        }
    }

    // 3. Petite short A-line navy skirt with fluffy white fur hem, white apron & 4 gold buttons (y = 6..13)
    for (let y = 6; y <= 13; y++) {
        const t = (y - 6) / 7;
        const rx = 7.6 - t * 3.4; // cinches to tiny 4.2 waist!
        const rz = 4.9 - t * 1.7; // sleek depth <= 4.9!
        for (let x = -8; x <= 8; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const ax = Math.abs(x);
                if (y === 6 || (y === 7 && r2 > 0.72)) {
                    g.set(x, y, z, z > 1 ? WHITE_SHADE : WHITE);
                } else if (y === 13) {
                    g.set(x, y, z, NAVY_DARK);
                } else if (z < 0 && ax <= 2) {
                    g.set(x, y, z, ax === 2 && y <= 8 ? WHITE_SHADE : WHITE);
                } else {
                    g.set(x, y, z, (x + y) % 4 === 0 ? NAVY_HI : NAVY);
                }
            }
        }
        // 4 double-breasted gold buttons (2x2) on front white apron
        if (y === 9 || y === 11) {
            for (const bx of [-1, 1]) {
                for (let z = -5; z <= -1; z++) {
                    if (g.has(bx, y, z)) { g.set(bx, y, z - 1, GOLD); break; }
                }
            }
        }
        // Gold hem leaf scroll on navy skirt sides
        if (y === 8 || y === 9) {
            for (const bx of [-5, -4, 4, 5]) {
                if ((y === 8 && Math.abs(bx) === 5) || (y === 9 && Math.abs(bx) === 4)) {
                    for (let z = -5; z <= -1; z++) {
                        if (g.has(bx, y, z)) { g.set(bx, y, z, GOLD); break; }
                    }
                }
            }
        }
    }
    // Crisp golden square belt buckle at tiny cinched waist (y = 12..14, z = -4)
    for (let bx = -1; bx <= 1; bx++) {
        for (let by = 12; by <= 14; by++) {
            const isHole = bx === 0 && by === 13;
            g.set(bx, by, -4, isHole ? NAVY_DARK : GOLD);
        }
    }

    // 4. Petite navy winter capelet with fur collar, gold shoulder embroidery & bright blue chest bow (y = 14..19)
    for (let y = 14; y <= 19; y++) {
        const t = (y - 14) / 5;
        const rx = 6.2 - t * 2.4;
        const rz = 4.2 - t * 1.2;
        for (let x = -7; x <= 7; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                if (y === 14 && r2 > 0.64) {
                    g.set(x, y, z, z > 1 ? WHITE_SHADE : WHITE);
                } else if (y >= 18) {
                    g.set(x, y, z, z > 1 ? WHITE_SHADE : WHITE);
                } else {
                    g.set(x, y, z, (x + y) % 5 === 0 ? NAVY_HI : NAVY);
                }
            }
        }
    }
    for (const side of [-1, 1] as const) {
        for (const [dx, dy] of [[3, 16], [4, 15]] as const) {
            for (let z = -5; z <= -1; z++) {
                if (g.has(side * dx, dy, z)) { g.set(side * dx, dy, z, GOLD); break; }
            }
            for (let z = 5; z >= 1; z--) {
                if (g.has(side * dx, dy, z)) { g.set(side * dx, dy, z, GOLD); break; }
            }
        }
    }
    // Bright royal-blue chest bow with glowing gold gem knot (y = 15..18, z = -4..-5)
    for (const side of [-1, 1] as const) {
        for (let dx = 1; dx <= 2; dx++) {
            for (let dy = 16; dy <= 17; dy++) {
                g.set(side * dx, dy, -4, dx === 1 ? BOW_BLUE : BOW_BLUE_HI);
                if (dx === 1) g.set(side * dx, dy, -5, BOW_BLUE);
            }
        }
        g.set(side * 1, 15, -5, BOW_BLUE);
    }
    g.set(0, 17, -5, '#fff7cc', true);
    g.set(0, 16, -5, GOLD);

    sculptChibiArms(g, {
        raisedSide: 1,
        sleeveMain: NAVY,
        sleeveShade: NAVY_DARK,
        cuffColor: WHITE,
    });

    // 5. Big wide cute mochi chibi head & sparkling sapphire-cyan jewel eyes
    sculptChibiHead(g, {
        baseHair: HAIR.base,
        hairShadow: HAIR.shadow,
        leftEye: {
            topDark: '#10183d',
            topMid: '#153894',
            mid: '#1680e6',
            bot: '#28ccff',
            glow: '#9cf9ff',
            brow: '#131d47',
        },
    });

    // 6. Silky indigo crown, 1-voxel bangs & electric-cyan cheek curls (clearly above shoulders!)
    sculptChibiHairCrownAndBangs(g, HAIR, {
        partOffsetX: -1,
        bangCenterDipY: 32,
        cheekLockTipY: 20,
        cheekInnerMidColor: '#1a8cf5',
        cheekInnerColor: '#3cd4ff',
        sideCurlOutward: true,
    });

    // 7. Physically separated airy indigo-to-cyan back hair & outward wavy side locks!
    sculptSeparatedBackHair(g, HAIR, { bottomY: 8, sideFlare: 2.6, waveAmp: 0.9, backMinZ: 9.0 });

    // 8. High wavy side ponytail bursting behind hat on viewer's LEFT (+X)
    paintHairRibbon(
        g,
        [
            [13.5, 44.5, 2.0, 2.8, 2.8, 2.6],
            [17.4, 41.5, 2.4, 3.2, 3.0, 2.8],
            [20.4, 38.0, 2.0, 2.8, 2.6, 2.4],
            [23.0, 35.8, 1.6, 1.9, 1.8, 1.6],
            [24.2, 37.0, 1.4, 1.0, 1.0, 0.95],
        ],
        (t, _x, y, z) => (
            y >= 43.5 && z < 4 ? HAIR.highlight :
            t < 0.35 ? HAIR.base :
            t < 0.65 ? HAIR.mid :
            t < 0.85 ? HAIR.lower : HAIR.tipGlow
        ),
    );
    paintHairRibbon(
        g,
        [
            [16.8, 39.0, 3.2, 2.1, 2.1, 1.9],
            [19.8, 34.8, 3.4, 1.8, 1.8, 1.7],
            [22.2, 32.5, 3.2, 1.1, 1.1, 1.0],
        ],
        (t) => (t < 0.4 ? HAIR.mid : t < 0.75 ? HAIR.lower : HAIR.tipGlow),
    );

    // 9. Scalloped navy-and-white fin-ears & vivid bright-blue butterfly bows with gold pearls
    for (const side of [-1, 1] as const) {
        const maxDx = side > 0 ? 20 : 18;
        const finZ = side > 0 ? -3 : -2;
        for (let dx = 14; dx <= maxDx; dx++) {
            const x = side * dx;
            const t = (dx - 14) / (maxDx - 14);
            const topY = Math.round(35.0 - t * 2.4);
            const botY = Math.round(32.2 - t * 2.0);
            const zSpan = dx <= 16 ? 2 : 1;
            for (let dz = -zSpan; dz <= zSpan; dz++) {
                if (dx >= maxDx - 1 && dz !== 0) continue;
                const z = finZ + dz;
                g.set(x, topY, z, NAVY);
                g.set(x, topY - 1, z, NAVY_HI);
                g.set(x, botY, z, (dx + dz) % 2 === 0 ? WHITE : WHITE_SHADE);
            }
        }
        const bx = side * 15.8;
        const by = 37.2;
        const bowZ = side > 0 ? -5 : -3;
        for (let dx = -3; dx <= 3; dx++) {
            for (let dy = -2; dy <= 2; dy++) {
                if (Math.abs(dx) === 0 && Math.abs(dy) >= 2) continue;
                if (Math.abs(dx) === 1 && Math.abs(dy) === 2) continue;
                for (let dz = -1; dz <= 1; dz++) {
                    if (Math.abs(dx) === 3 && Math.abs(dz) === 1) continue;
                    const isCenter = Math.abs(dx) <= 1 && dy === 0;
                    const col = isCenter ? GOLD : dy >= 1 ? BOW_BLUE_HI : BOW_BLUE;
                    g.set(Math.round(bx + dx), by + dy, bowZ + dz, col, isCenter && dz === -1);
                }
            }
        }
        g.set(Math.round(bx), by, bowZ - 2, '#fff099', true);
    }

    // 10. Sweeping curved indigo ahoge on viewer's RIGHT (-X)
    paintTube(
        g,
        [
            [-1.2, 50.2, 0, 1.3],
            [-2.4, 54.0, 0, 1.45],
            [-5.0, 57.5, 0, 1.65],
            [-8.8, 59.6, 0, 1.65],
            [-12.2, 58.6, 0, 1.45],
            [-13.8, 55.8, 0, 1.2],
            [-12.4, 53.6, 0, 0.9],
        ],
        (t, _x, y, z) => (
            z > 0.6 ? HAIR.shadow :
            t > 0.3 && t < 0.7 && y > 56 ? HAIR.highlight :
            t > 0.2 && t < 0.75 ? HAIR.light : HAIR.base
        ),
    );

    // 11. Watertight inverse-rotated tilted mini top hat ("IV" + gold band + 2 white roses) on viewer's LEFT (+X)
    const hx = 7.4;
    const hy = 49.4;
    const hz = -1.2;
    const tilt = 0.34;
    const ct = Math.cos(tilt);
    const st = Math.sin(tilt);
    for (let wx = -2; wx <= 22; wx++) {
        for (let wy = 45; wy <= 64; wy++) {
            for (let wz = -10; wz <= 7; wz++) {
                const dx0 = wx - hx;
                const dy0 = wy - hy;
                const lz = wz - hz;
                const lx = dx0 * ct - dy0 * st;
                const ly = dx0 * st + dy0 * ct;
                if (ly < -0.5 || ly > 11.2) continue;
                const r = Math.hypot(lx, lz);
                const isBrim = ly <= 1.7;
                const maxR = isBrim ? 8.2 : 5.5 + ly * 0.08;
                if (r > maxR) continue;
                let col = NAVY;
                if (isBrim) {
                    col = ly < 0.6 ? NAVY_DARK : r > 7.0 ? NAVY_HI : NAVY;
                } else if (ly >= 1.7 && ly <= 3.6) {
                    col = ly < 2.6 ? GOLD_SHADE : GOLD;
                } else if (ly >= 10.2) {
                    col = NAVY_HI;
                } else if (lz < -2.2 && ly >= 4.4 && ly <= 9.2) {
                    col = NAVY_DARK;
                }
                let emissive = false;
                if (!isBrim && lz <= -3.5 && r >= maxR - 1.35 && ly >= 4.2 && ly <= 9.4) {
                    const isI = Math.abs(lx - 2.5) <= 0.56 && ly >= 4.6 && ly <= 9.0;
                    const isISerif = Math.abs(lx - 2.5) <= 1.0 && (Math.abs(ly - 4.8) <= 0.45 || Math.abs(ly - 8.8) <= 0.45);
                    const vy = (ly - 4.6) / 4.2;
                    const vCenter = -1.5;
                    const vHalf = 0.22 + vy * 1.6;
                    const isV = ly >= 4.6 && ly <= 9.0 && Math.abs(Math.abs(lx - vCenter) - vHalf) <= 0.54;
                    if (isI || isISerif || isV) {
                        col = '#ffe885';
                        emissive = true;
                    }
                }
                g.set(wx, wy, wz, col, emissive);
            }
        }
    }
    const toHatWorld = (lx: number, ly: number, lz: number): readonly [number, number, number] => [
        hx + lx * ct + ly * st,
        hy - lx * st + ly * ct,
        hz + lz,
    ];
    for (const [rlx, rly, rlz] of [[4.0, 2.6, -5.9], [0.5, 2.8, -6.3]] as const) {
        const [rx, ry, rz] = toHatWorld(rlx, rly, rlz);
        fillEllipsoid(g, rx, ry, rz, 1.9, 1.9, 1.4, (x, y) => (
            (Math.round(x) + Math.round(y)) % 2 === 0 ? '#ffffff' : WHITE_SHADE
        ));
    }
    for (const [llx, lly, llz] of [[6.2, 2.2, -5.3], [2.2, 1.4, -6.7], [-1.7, 2.0, -6.1]] as const) {
        const [lx, ly, lz] = toHatWorld(llx, lly, llz);
        fillEllipsoid(g, lx, ly, lz, 1.25, 1.0, 1.0, () => '#78b03c');
    }

    return g.buildAtResolution(resolutionScale, V_HD, V_HD, V_HD, 0, -0.5, 0, true);
}

/**
 * V7 Hero 2: 银鳞龙 (`chatgpt-dragon.png`)
 * Big wide cute mochi head + petite white slit ceremonial gown + distinct bat wings & separated lilac-silver hair!
 */
export function buildDragonGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const HAIR: HairPalette = {
        deep: '#6b60a6',
        shadow: '#9588c9',
        base: '#e8e3fa',
        light: '#f5f2ff',
        highlight: '#ffffff',
        mid: '#d4cbf2',
        lower: '#beb2e8',
        tip: '#ab9cde',
        tipGlow: '#e8e2ff',
    };
    const DRESS_W = '#ffffff';
    const DRESS_MID = '#ece9fa';
    const DRESS_SHADE = '#c4bede';
    const SILVER_LINE = '#5c528c';

    // 1. Dainty white strapped shoes & slim stepping legs (y = 0..6, +X stepped slightly forward)
    sculptChibiBoots(g, {
        sole: '#655f87',
        bootDark: DRESS_SHADE,
        bootMain: DRESS_MID,
        bootTop: DRESS_W,
        leg: SKIN,
        stanceX: 3,
        leftFootZShift: -1,
    });

    // 2. Petite cinched-waist ceremonial snow-white slit gown (y = 6..13)
    for (let y = 6; y <= 13; y++) {
        const t = (y - 6) / 7;
        const rx = 7.6 - t * 3.4;
        const rz = 4.9 - t * 1.7;
        for (let x = -8; x <= 8; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                // Signature right-thigh (+X) dress slit showing slim stepping leg
                if (z < -1 && x >= 1 && x <= 4 && y <= 10) {
                    g.set(x, y, z, x === 4 ? SKIN_SHADE : SKIN);
                    continue;
                }
                let col = DRESS_W;
                if (y === 6 && r2 > 0.72) col = DRESS_SHADE;
                else if (y === 13) col = Math.abs(x) <= 2 && z < 0 ? '#c8bdf5' : SILVER_LINE;
                else if (z > 1) col = DRESS_MID;
                else if ((x + y) % 5 === 0) col = DRESS_MID;
                g.set(x, y, z, col);
            }
        }
    }
    // Petite bare-shoulder bodice & Mandarin white collar (y = 14..19)
    for (let y = 14; y <= 19; y++) {
        const t = (y - 14) / 5;
        const rx = 5.2 - t * 1.6;
        const rz = 3.8 - t * 0.8;
        for (let x = -6; x <= 6; x++) {
            for (let z = -4; z <= 4; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const isBareShoulder = y >= 17 && y <= 18 && Math.abs(x) >= 3 && z < 1;
                const isCollar = y === 19 && Math.abs(x) <= 2;
                let col = isBareShoulder ? SKIN : isCollar ? DRESS_W : z > 1 ? DRESS_MID : DRESS_W;
                if (y === 17 && Math.abs(x) <= 1 && z <= -3) col = SILVER_LINE;
                g.set(x, y, z, col);
            }
        }
    }
    // Coiled white-and-silver roses at slim hips & lower hem + dainty silver tassels
    for (const [rx, ry, rz] of [[3, 12.8, -3.8], [-3, 12.8, -3.8], [-2, 8.0, -4.8]] as const) {
        fillEllipsoid(g, rx, ry, rz, 1.4, 1.4, 0.9, (x, y) => (
            (Math.round(x) + Math.round(y)) % 2 === 0 ? WHITE : SILVER_LINE
        ));
    }
    for (let y = 8; y <= 12; y++) {
        g.set(-4, y, -4, y % 2 === 0 ? SILVER_LINE : DRESS_MID);
    }

    sculptChibiArms(g, {
        raisedSide: 1,
        sleeveMain: DRESS_W,
        sleeveShade: DRESS_SHADE,
        cuffColor: DRESS_MID,
    });

    // Cute sculpted silver-white bat dragon wings sprouting cleanly from back (z = 2.5..4.8, crisp slate ribs & wider span!)
    for (const side of [-1, 1] as const) {
        for (let dx = 5; dx <= 18; dx++) {
            const t = (dx - 5) / 13;
            const topY = Math.round(20.0 + Math.sin(t * Math.PI * 0.72) * 4.2 - t * 2.8);
            const scalloped = Math.sin(t * Math.PI * 3.0) > 0.15 ? 0 : 1;
            const botY = Math.round(14.5 - Math.sin(t * Math.PI) * 2.2 - t * 1.4 + scalloped);
            const wz = Math.round(2.8 + t * 1.8);
            for (let y = botY; y <= topY; y++) {
                const isRib = y >= topY - 1 || dx === 18 || (dx === 11 && y >= botY + 1) || (dx === 15 && y >= botY + 1);
                g.set(side * dx, y, wz, isRib ? '#564d87' : '#d2cceb');
                g.set(side * dx, y, wz - 1, isRib ? '#746aa8' : DRESS_W);
            }
        }
    }

    // Cute curled scaly silver dragon tail sweeping cleanly out viewer's LEFT (+X, below hair tips)
    paintTube(
        g,
        [
            [0, 7.5, 4.4, 1.7], [4.8, 6.8, 5.4, 1.8], [9.5, 6.8, 4.0, 1.8],
            [13.4, 7.8, 1.4, 1.6], [14.8, 9.6, -0.6, 1.3], [13.2, 10.6, -1.0, 0.95],
        ],
        (_t, x, y, z) => ((Math.round(x) + Math.round(y)) % 2 === 0 ? WHITE : z > 3 ? '#9992bd' : '#cfc9e8'),
    );

    // 3. Big wide cute mochi chibi head & vivid plum-lavender jewel eyes
    sculptChibiHead(g, {
        baseHair: HAIR.base,
        hairShadow: HAIR.shadow,
        leftEye: {
            topDark: '#1f103d',
            topMid: '#482d8c',
            mid: '#845ce0',
            bot: '#bb94ff',
            glow: '#f4ebff',
            brow: '#342261',
        },
    });

    // 4. Silky lilac-silver layered crown, bangs & physically separated wavy back hair
    sculptChibiHairCrownAndBangs(g, HAIR, {
        bangCenterDipY: 32,
        cheekLockTipY: 20,
        sideCurlOutward: true,
    });
    sculptSeparatedBackHair(g, HAIR, { bottomY: 9, sideFlare: 2.8, waveAmp: 1.0, backMinZ: 9.0 });

    // 5. Pointed elf ears peeking delicately at temples
    for (const side of [-1, 1] as const) {
        for (let dx = 14; dx <= 19; dx++) {
            const x = side * dx;
            const t = (dx - 14) / 5;
            const topY = Math.round(34.5 - t * 0.5);
            const botY = Math.round(31.8 + t * 2.4);
            for (let y = botY; y <= topY; y++) {
                g.set(x, y, -2, y === botY && dx <= 16 ? BLUSH_SOFT : dx >= 18 ? SKIN_SHADE : SKIN);
                if (dx <= 17) g.set(x, y, -1, SKIN_SHADE);
            }
        }
    }

    // 6. Sculpted coiled white rose hair clip on viewer's RIGHT temple (-X)
    fillEllipsoid(g, -13.0, 42.0, -8.4, 2.9, 2.9, 1.5, (x, y) => {
        const d = Math.hypot(x + 13.0, y - 42.0);
        return Math.round(d * 1.65) % 2 === 0 ? WHITE : SILVER_LINE;
    });

    // 7. Curved ribbed silver-lavender dragon horns (y = 48..63) & center silver ahoge
    for (const side of [-1, 1] as const) {
        paintTube(
            g,
            [
                [side * 8.6, 48.0, -0.8, 3.0],
                [side * 11.6, 52.4, -0.8, 2.5],
                [side * 11.4, 56.6, -0.4, 2.0],
                [side * 9.8, 60.2, 0.0, 1.5],
                [side * 10.6, 63.0, 0.0, 1.0],
            ],
            (t, _x, y, z) => {
                const isRib = Math.round(y) % 3 === 0;
                if (isRib) return '#857ead';
                if (z > 0.6) return '#b3acd4';
                return t > 0.55 ? WHITE : '#e2dff5';
            },
        );
    }
    paintTube(
        g,
        [[0, 50.2, 0, 1.2], [0, 54.4, 0, 1.3], [-2.2, 58.0, 0, 1.2], [-4.8, 57.4, 0, 1.0], [-4.2, 55.2, 0, 0.8]],
        (_t, _x, _y, z) => (z > 0.5 ? HAIR.shadow : WHITE),
    );

    // 8. Floating glowing pale-cyan mini ghost buddy beside viewer's LEFT (+X)
    fillEllipsoid(g, 20.5, 34.0, -1.8, 3.5, 3.5, 2.7, (_x, y, z) => (
        y <= 31.4 ? '#9ad2ff' : z < -3.2 ? '#f2fcff' : '#cef0ff'
    ), true);
    paintTube(
        g,
        [[23.4, 32.8, -1.8, 1.7], [25.2, 33.4, -1.8, 1.0]],
        () => '#b5e2ff',
        true,
    );
    for (const gx of [18, 20]) {
        g.set(gx, 34, -4, '#2d3b66');
        g.set(gx, 35, -4, '#2d3b66');
    }

    return g.buildAtResolution(resolutionScale, V_HD, V_HD, V_HD, 0, -0.5, 0, true);
}

/**
 * V7 Hero 3: 小书灵 (`claude-book.png`)
 * Big cute round mochi head (no conehead!) + petite cream-and-olive corset doll dress + flowing separated copper hair!
 */
export function buildBookGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const HAIR: HairPalette = {
        deep: '#6e230d',
        shadow: '#a13815',
        base: '#e05d22',
        light: '#f7853b',
        highlight: '#ffd085',
        mid: '#cc4e1b',
        lower: '#b53f14',
        tip: '#9e330e',
        tipGlow: '#f5843d',
    };
    const CREAM = '#f7eed8';
    const CREAM_SHADE = '#d9cbb0';
    const OLIVE = '#303424';
    const OLIVE_HI = '#4a5038';
    const ORANGE = '#e65d20';
    const GOLD = '#ffd452';

    // 1. Dainty laced cream-and-tan scholar boots & slim legs (y = 0..6)
    sculptChibiBoots(g, {
        sole: '#4d3929',
        bootDark: '#877059',
        bootMain: CREAM_SHADE,
        bootTop: CREAM,
        leg: SKIN,
        laces: '#59412d',
        stanceX: 3,
    });

    // 2. Petite cinched-corset cream & dark-olive A-line scholar dress (y = 6..14)
    for (let y = 6; y <= 14; y++) {
        const t = (y - 6) / 8;
        const rx = 7.8 - t * 3.6; // cinches to tiny 4.2 corset waist!
        const rz = 5.0 - t * 1.8;
        for (let x = -8; x <= 8; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const ax = Math.abs(x);
                if (y >= 12) {
                    g.set(x, y, z, OLIVE);
                } else if (y === 6) {
                    g.set(x, y, z, CREAM_SHADE);
                } else if (z < 0 && ax <= 3 - Math.floor(t * 1.5)) {
                    g.set(x, y, z, ax % 2 === 0 ? CREAM : CREAM_SHADE);
                } else {
                    const isUnderRuffle = y === 7 && r2 > 0.72;
                    g.set(x, y, z, isUnderRuffle ? CREAM : (x + y) % 4 === 0 ? OLIVE_HI : OLIVE);
                }
            }
        }
        // 4 gold corset buttons (y = 12 & 14)
        if (y === 12 || y === 14) {
            for (const bx of [-1, 1]) {
                for (let z = -5; z <= -1; z++) {
                    if (g.has(bx, y, z)) { g.set(bx, y, z - 1, GOLD); break; }
                }
            }
        }
        // Orange-gold floral motifs on dark-olive skirt panels
        if (y === 9 || y === 10) {
            for (const bx of [-5, 5]) {
                for (let z = -5; z <= -1; z++) {
                    if (g.has(bx, y, z)) {
                        g.set(bx, y, z, ORANGE);
                        if (y === 9) g.set(bx, y, z - 1, GOLD);
                        break;
                    }
                }
            }
        }
    }
    // Hanging bright terracotta-orange ribbon sash on viewer's RIGHT (-X, y = 7..13)
    for (let y = 7; y <= 13; y++) {
        const sx = y <= 9 ? -2 : -1;
        g.set(sx, y, -4, ORANGE);
        g.set(sx - 1, y, -4, y <= 8 ? '#b84014' : ORANGE);
        if (y >= 11) g.set(sx, y, -5, ORANGE);
    }

    // 3. Petite cream scholar capelet with orange daisy collar brooch & dark-olive bow (y = 15..19)
    for (let y = 15; y <= 19; y++) {
        const t = (y - 15) / 4;
        const rx = 6.2 - t * 2.4;
        const rz = 4.2 - t * 1.2;
        for (let x = -7; x <= 7; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const isTrim = y === 15 && r2 > 0.72;
                const isBow = y >= 16 && y <= 18 && z < -2 && Math.abs(x) <= 1;
                const isShoulderMotif = y === 17 && Math.abs(x) === 3 && z < -1;
                g.set(x, y, z, isBow ? OLIVE : isShoulderMotif ? '#c9934c' : isTrim ? '#c49654' : z > 1 ? CREAM_SHADE : CREAM);
            }
        }
    }
    for (let dx = -1; dx <= 1; dx++) {
        g.set(dx, 18, -4, dx === 0 ? GOLD : ORANGE, dx === 0);
        if (dx === 0) g.set(0, 17, -4, ORANGE);
    }

    sculptChibiArms(g, {
        raisedSide: 1,
        sleeveMain: CREAM,
        sleeveShade: CREAM_SHADE,
        cuffColor: CREAM,
    });

    // 4. Big wide cute mochi chibi head & warm amber-gold jewel eyes
    sculptChibiHead(g, {
        baseHair: HAIR.base,
        hairShadow: HAIR.shadow,
        leftEye: {
            topDark: '#2b130a',
            topMid: '#693012',
            mid: '#d47018',
            bot: '#ffb529',
            glow: '#fff496',
            brow: '#4a1c0c',
        },
    });

    // 5. Lush round silky copper-ginger crown (gentle crownLift = 1.6 -> smooth round chibi dome >= 1.16m!)
    sculptChibiHairCrownAndBangs(g, HAIR, {
        crownLift: 1.6,
        bangCenterDipY: 32,
        cheekLockTipY: 20,
        sideCurlOutward: true,
    });

    // 6. Physically separated airy copper back hair & sweeping curved outer side locks!
    sculptSeparatedBackHair(g, HAIR, { bottomY: 8, sideFlare: 3.0, waveAmp: 0.9, backMinZ: 8.8 });

    // 7. Large sculpted terracotta-orange daisy flower + gold center + twin cream/olive ribbons (-X)
    const fx = -13.6;
    const fy = 45.6;
    const fz = -9.2;
    for (let dx = -4; dx <= 4; dx++) {
        for (let dy = -4; dy <= 4; dy++) {
            const d2 = dx * dx + dy * dy;
            if (d2 > 17) continue;
            const ang = Math.atan2(dy, dx);
            if (d2 > 10 && Math.cos(ang * 8) < -0.1) continue;
            const isCenter = d2 <= 3.0;
            const isEdge = d2 > 11;
            const wx = Math.round(fx + dx);
            const wy = Math.round(fy + dy);
            const wz = Math.round(fz + Math.max(0, -dx * 0.35));
            g.set(wx, wy, wz, isCenter ? GOLD : isEdge ? '#ff8438' : ORANGE, isCenter);
            g.set(wx, wy, wz + 1, isCenter ? '#d9a42e' : '#8f2e0e');
        }
    }
    paintHairRibbon(
        g,
        [[-14.2, 41.2, -8.2, 1.35, 1.35, 0.95], [-16.2, 36.8, -7.4, 1.4, 1.35, 0.9], [-17.2, 32.0, -6.8, 1.1, 1.1, 0.8]],
        (_t, x) => (Math.round(x) <= -16 ? OLIVE : CREAM),
    );
    paintHairRibbon(
        g,
        [[-15.4, 40.8, -6.4, 1.25, 1.25, 0.85], [-17.8, 37.2, -5.6, 1.3, 1.25, 0.8], [-19.0, 34.4, -5.2, 1.0, 1.0, 0.7]],
        (_t, _x, y) => (Math.round(y) % 3 === 0 ? OLIVE : CREAM_SHADE),
    );

    return g.buildAtResolution(resolutionScale, V_HD, V_HD, V_HD, 0, -0.5, 0, true);
}

/**
 * V7 Hero 4: 星瞳猫 (`gemini-cat.png`)
 * Big cute wide mochi head + giant plush cat ears + petite starry off-shoulder dress + separated pastel hair!
 */
export function buildCatGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const HAIR: HairPalette = {
        deep: '#4c52ad',
        shadow: '#6a72d9',
        base: '#8d92f7',
        light: '#b0b6ff',
        highlight: '#dce2ff',
        mid: '#b08ef7',
        lower: '#de8feb',
        tip: '#f5a2db',
        tipGlow: '#ffd0f2',
    };
    const NIGHT = '#241f50';
    const NIGHT_HI = '#393275';
    const NIGHT_DARK = '#161336';
    const LAVENDER = '#b69eff';
    const CYAN = '#5ef4ff';
    const GOLD = '#f5d278';

    // 1. Dainty purple Mary-Jane shoes with fluffy white ankle socks & slim legs (y = 0..6)
    sculptChibiBoots(g, {
        sole: '#241d4a',
        bootDark: '#362d6e',
        bootMain: '#52469c',
        bootTop: WHITE,
        leg: SKIN,
        sockCuff: WHITE,
        stanceX: 3,
    });

    // 2. Petite cinched-waist cosmic starlight A-line skirt with glowing cyan stars & white petticoat (y = 6..13)
    for (let y = 6; y <= 13; y++) {
        const t = (y - 6) / 7;
        const rx = 7.8 - t * 3.6;
        const rz = 4.9 - t * 1.7;
        for (let x = -8; x <= 8; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                if (y === 6 || (y === 7 && r2 > 0.68)) {
                    g.set(x, y, z, (x + z) % 2 === 0 ? WHITE : WHITE_SHADE);
                } else if (y === 8 && r2 > 0.78) {
                    g.set(x, y, z, GOLD);
                } else if (y === 13) {
                    const isBuckleHole = z < -2 && Math.abs(x) <= 1;
                    g.set(x, y, z, isBuckleHole ? NIGHT_DARK : LAVENDER);
                } else {
                    g.set(x, y, z, (x + y) % 4 === 0 ? NIGHT_HI : NIGHT);
                }
            }
        }
    }
    // Glowing 4-point cyan cosmic stars across skirt
    for (const [sx, sy] of [[4, 10], [-4, 10], [0, 10]] as const) {
        for (let z = -5; z <= -1; z++) {
            if (g.has(sx, sy, z)) {
                const sz = z - 1;
                g.set(sx, sy, sz, '#e8ffff', true);
                g.set(sx, sy + 1, sz, CYAN, true);
                g.set(sx, sy - 1, sz, CYAN, true);
                g.set(sx - 1, sy, sz, CYAN, true);
                g.set(sx + 1, sy, sz, CYAN, true);
                break;
            }
        }
    }
    for (const [dx, dy] of [[2, 11], [-2, 11], [5, 9], [-5, 9]] as const) {
        for (let z = -5; z <= -1; z++) {
            if (g.has(dx, dy, z)) { g.set(dx, dy, z, '#98e6ff', true); break; }
        }
    }

    // Petite off-shoulder starlight bodice with lavender chest bow & glowing cyan star gem (y = 14..19)
    for (let y = 14; y <= 19; y++) {
        const t = (y - 14) / 5;
        const rx = 5.4 - t * 1.8;
        const rz = 3.8 - t * 0.8;
        for (let x = -6; x <= 6; x++) {
            for (let z = -4; z <= 4; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const isBareShoulder = y >= 17 && y <= 18 && Math.abs(x) >= 3 && z < 1;
                const isTrim = y === 16 && z < 0 && Math.abs(x) <= 3;
                g.set(x, y, z, isBareShoulder ? SKIN : isTrim ? GOLD : NIGHT);
            }
        }
    }
    for (let bx = -2; bx <= 2; bx++) {
        for (let by = 16; by <= 18; by++) {
            if (bx === 0 && by === 18) continue;
            g.set(bx, by, -4, LAVENDER);
        }
    }
    g.set(0, 17, -5, '#e8ffff', true);
    g.set(0, 18, -5, CYAN, true);
    g.set(0, 16, -5, CYAN, true);
    g.set(-1, 17, -5, CYAN, true);
    g.set(1, 17, -5, CYAN, true);

    sculptChibiArms(g, {
        raisedSide: 1,
        sleeveMain: NIGHT,
        sleeveShade: NIGHT_DARK,
        cuffColor: WHITE,
    });

    // Cute curled gradient periwinkle-to-pink cat tail sweeping cleanly out viewer's RIGHT (-X, below hair tips)
    paintTube(
        g,
        [
            [0, 7.5, 4.5, 1.7], [-5.0, 6.8, 5.4, 1.8], [-10.0, 6.8, 4.0, 1.9],
            [-14.2, 8.6, 1.6, 2.0], [-16.2, 12.0, -0.4, 1.85], [-14.8, 14.4, -0.8, 1.45],
        ],
        (t, _x, y, _z, _cx, cy) => (
            t >= 0.48 ? (y > cy ? HAIR.tipGlow : HAIR.tip) : (y > cy ? HAIR.light : HAIR.base)
        ),
    );

    // 3. Big wide cute mochi chibi head & spirited heterochromia jewel eyes (crimson +X, amber-gold -X)
    sculptChibiHead(g, {
        baseHair: HAIR.base,
        hairShadow: HAIR.shadow,
        leftEye: {
            topDark: '#360b20',
            topMid: '#851846',
            mid: '#db2a6c',
            bot: '#ff528f',
            glow: '#ffc2da',
            brow: '#2d2261',
        },
        rightEye: {
            topDark: '#3b1e08',
            topMid: '#874c15',
            mid: '#d68c1c',
            bot: '#ffbe30',
            glow: '#fff3a3',
            brow: '#2d2261',
        },
    });

    // 4. Periwinkle-to-pink layered crown, bangs & physically separated airy wavy hair
    sculptChibiHairCrownAndBangs(g, HAIR, {
        bangCenterDipY: 32,
        cheekLockTipY: 20,
        cheekInnerMidColor: '#c988eb',
        cheekInnerColor: '#f5a2db',
        sideCurlOutward: true,
    });
    sculptSeparatedBackHair(g, HAIR, { bottomY: 9, sideFlare: 2.8, waveAmp: 1.0, backMinZ: 8.8 });

    // Twin round braided periwinkle side hair buns tucked right below the cat ears
    for (const side of [-1, 1] as const) {
        fillEllipsoid(g, side * 15.8, 41.8, -0.8, 3.1, 3.1, 2.8, (x, y, z) => {
            const groove = (Math.round(x) + Math.round(y)) % 3 === 0;
            if (y >= 43.4 && z < 0) return HAIR.highlight;
            return groove ? HAIR.shadow : HAIR.base;
        });
        paintTube(
            g,
            [[side * 16.8, 38.8, -0.8, 1.25], [side * 19.0, 37.4, -0.8, 0.9]],
            () => HAIR.light,
        );
    }

    // 5. Giant adorable plush 3D cat ears with snow-white fur tufts & soft pink insides (y = 48..61)
    for (const side of [-1, 1] as const) {
        for (let dy = 0; dy <= 13; dy++) {
            const halfW = Math.round(6.0 - dy * 0.42);
            const cx = side * (9.6 + dy * 0.22);
            const depth = dy <= 6 ? 3 : dy <= 10 ? 2 : 1;
            for (let dx = -halfW; dx <= halfW; dx++) {
                const isInner = dy >= 1 && dy <= 10 && Math.abs(dx) <= Math.max(0, halfW - 1);
                const isWhiteTuft = isInner && dy <= 5 && Math.abs(dx) >= halfW - 2;
                const innerCol = isWhiteTuft ? WHITE : '#ffbacd';
                for (let dz = -depth; dz <= depth; dz++) {
                    if (Math.abs(dx) === halfW && Math.abs(dz) === depth) continue;
                    const col = dz < 0 && isInner ? innerCol : dz > 0 ? HAIR.deep : dy >= 10 ? HAIR.light : HAIR.base;
                    g.set(Math.round(cx + dx), 48 + dy, -1 + dz, col);
                }
            }
        }
    }

    // 6. Twin glowing iridescent 4-point cyan & pink star hairpins on viewer's RIGHT (-X)
    const drawStarPin = (sx: number, sy: number, sz: number, rad: number, primary: string, secondary: string) => {
        for (let dx = -rad; dx <= rad; dx++) {
            for (let dy = -rad; dy <= rad; dy++) {
                const manh = Math.abs(dx) + Math.abs(dy);
                if (manh > rad) continue;
                if (Math.abs(dx) >= 2 && Math.abs(dy) >= 2) continue;
                const col = manh === 0 ? '#ffffff' : dx + dy > 0 ? primary : secondary;
                g.set(Math.round(sx + dx), Math.round(sy + dy), sz, col, true);
                g.set(Math.round(sx + dx), Math.round(sy + dy), sz + 1, NIGHT);
            }
        }
    };
    drawStarPin(-10.8, 45.0, -11, 4, CYAN, '#ff85d0');
    drawStarPin(-13.2, 41.0, -10, 3, '#ff85d0', CYAN);

    // 7. Curled periwinkle ahoge centered between the cat ears (y = 50..62)
    paintTube(
        g,
        [[0, 50.4, 0, 1.3], [0.5, 54.4, 0, 1.4], [-0.5, 58.6, 0, 1.4], [-3.8, 60.6, 0, 1.3], [-6.2, 58.4, 0, 1.0]],
        (_t, _x, y, z) => (z > 0.5 ? HAIR.shadow : y >= 57 ? HAIR.highlight : HAIR.base),
    );

    return g.buildAtResolution(resolutionScale, V_HD, V_HD, V_HD, 0, -0.5, 0, true);
}

/**
 * V7 Hero 5: 金斧姬 (`grok-axe.png`)
 * Big wide cute mochi head + petite gothic battle dress & cape + SHORT bob nape + FREE-FLOATING golden twintails!
 */
export function buildAxeGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const HAIR: HairPalette = {
        deep: '#995d18',
        shadow: '#c48024',
        base: '#f5be4e',
        light: '#ffdc78',
        highlight: '#fff5b8',
        mid: '#e8aa3c',
        lower: '#dba034',
        tip: '#f5c762',
        tipGlow: '#ffeda8',
    };
    const OBSIDIAN = '#1d1926';
    const OBSIDIAN_HI = '#342d42';
    const OBSIDIAN_DARK = '#110e18';
    const CRIMSON = '#9e1934';
    const CRIMSON_HI = '#cc2545';
    const GOLD = '#f5c647';
    const GOLD_HI = '#ffea8c';

    // 1. Dainty gothic black boots with gold buckles & slim dark tights with gold thigh garter (-X) (y = 0..6)
    sculptChibiBoots(g, {
        sole: OBSIDIAN_DARK,
        bootDark: OBSIDIAN_DARK,
        bootMain: OBSIDIAN,
        bootTop: OBSIDIAN_HI,
        leg: '#594548',
        legShade: '#3d2f33',
        sideButton: GOLD,
        garterSide: -1,
        garterColor: GOLD,
        stanceX: 3,
    });

    // 2. Compact dramatic gothic cape with crimson inner lining & gold hem (y = 5..16, z <= 5.5!)
    for (let y = 5; y <= 16; y++) {
        const t = (y - 5) / 11;
        const leftMaxX = Math.round(9.8 - t * 4.2);
        const rightMaxX = Math.round(11.4 - t * 5.2);
        const zBack = Math.round(5.6 - t * 1.6);
        for (let x = -rightMaxX; x <= leftMaxX; x++) {
            const hemY = 5 + (Math.abs(x) < 6 ? Math.round((1 - Math.abs(x) / 6) * 2.0) : 0);
            if (y < hemY) continue;
            for (let z = 0; z <= zBack; z++) {
                if (z < 3 && x > -6 && x < 6) continue;
                const edgeDist = x < 0 ? (-x / (rightMaxX + 0.5)) : (x / (leftMaxX + 0.5));
                if (edgeDist > 1.0) continue;
                const isCrimsonLining = z <= 2 || (Math.abs(x) >= 6 && z <= 3 && y <= 11);
                const isGoldScroll = !isCrimsonLining && y === hemY + 1 && (Math.abs(x) % 3 !== 1);
                const col = isCrimsonLining
                    ? (y <= hemY + 1 ? CRIMSON : CRIMSON_HI)
                    : isGoldScroll
                        ? GOLD
                        : (z > 4 ? '#272136' : (x + y) % 5 === 0 ? OBSIDIAN_HI : '#2c253b');
                g.set(x, y, z, col);
            }
        }
    }

    // 3. Petite cinched-waist gothic A-line battle skirt with crimson petticoat & gold filigree (y = 6..13)
    for (let y = 6; y <= 13; y++) {
        const t = (y - 6) / 7;
        const rx = 7.8 - t * 3.6;
        const rz = 4.9 - t * 1.7;
        for (let x = -8; x <= 8; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                if (y === 6 || (y === 7 && r2 > 0.76)) {
                    g.set(x, y, z, y === 6 ? '#751226' : CRIMSON);
                } else if (y === 8 && r2 > 0.78 && (x + z) % 2 === 0) {
                    g.set(x, y, z, GOLD);
                } else if (y === 13) {
                    g.set(x, y, z, OBSIDIAN_DARK);
                } else {
                    g.set(x, y, z, (x + y) % 4 === 0 ? OBSIDIAN_HI : OBSIDIAN);
                }
            }
        }
    }
    // Iconic gold Ø waist buckle (y = 12..14, z = -4)
    for (let bx = -1; bx <= 1; bx++) {
        for (let by = 12; by <= 14; by++) {
            const isRing = Math.abs(bx) === 1 || by === 12 || by === 14;
            const isSlash = bx === 0 && by === 13;
            if (isRing || isSlash) g.set(bx, by, -4, GOLD);
        }
    }

    // 4. Petite gothic bodice, white shirt peek, black neck bow & upturned crimson vampire collar (y = 14..19)
    for (let y = 14; y <= 19; y++) {
        const t = (y - 14) / 5;
        const rx = 5.6 - t * 1.8;
        const rz = 3.8 - t * 0.8;
        for (let x = -6; x <= 6; x++) {
            for (let z = -4; z <= 4; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const isShirt = y >= 15 && y <= 17 && z < -1 && Math.abs(x) <= 1;
                const isGoldShoulder = y === 17 && Math.abs(x) >= 3 && z < 1;
                const isCollar = y >= 18 && (Math.abs(x) >= 2 || z >= 1);
                g.set(x, y, z, isCollar ? CRIMSON_HI : isGoldShoulder ? GOLD : isShirt ? WHITE : OBSIDIAN);
            }
        }
    }
    for (const side of [-1, 1] as const) {
        for (let dx = 4; dx <= 7; dx++) {
            g.set(side * dx, 19, -1, CRIMSON_HI);
            g.set(side * dx, 18, -1, CRIMSON);
            g.set(side * dx, 19, 0, CRIMSON);
            g.set(side * dx, 19, 1, CRIMSON_HI);
            g.set(side * dx, 20, 1, CRIMSON_HI);
        }
    }
    for (let x = -4; x <= 4; x++) {
        g.set(x, 20, 2, CRIMSON_HI);
        g.set(x, 19, 3, CRIMSON);
    }
    for (let bx = -2; bx <= 2; bx++) {
        for (let by = 17; by <= 18; by++) {
            g.set(bx, by, -4, Math.abs(bx) === 0 ? OBSIDIAN_DARK : OBSIDIAN_HI);
        }
    }

    sculptChibiArms(g, {
        raisedSide: 1,
        sleeveMain: OBSIDIAN,
        sleeveShade: OBSIDIAN_DARK,
        cuffColor: WHITE,
        cuffBandColor: GOLD,
    });

    // 5. Big wide cute mochi chibi head & signature sapphire-azure Grok jewel eyes
    sculptChibiHead(g, {
        baseHair: HAIR.base,
        hairShadow: HAIR.shadow,
        leftEye: {
            topDark: '#101842',
            topMid: '#163a9e',
            mid: '#1b72eb',
            bot: '#38b6ff',
            glow: '#a8efff',
            brow: '#522f1a',
        },
    });

    // 6. Sleek honey-blonde crown, 1-voxel bangs & SHORT nape bob (leaves crimson collar & gothic cape 100% clear!)
    sculptChibiHairCrownAndBangs(g, HAIR, {
        partOffsetX: 1,
        bangCenterDipY: 32,
        cheekLockTipY: 21,
        sideCurlOutward: true,
    });
    sculptSeparatedBackHair(g, HAIR, { shortBob: true });

    // 7. Two lush, bouncy, FREE-FLOATING golden twintails + black ribbon bows + symmetrical gothic bat wings!
    for (const side of [-1, 1] as const) {
        paintHairRibbon(
            g,
            [
                [side * 14.8, 44.5, 0.8, 2.8, 3.0, 2.8],
                [side * 18.2, 36.5, 1.6, 3.2, 3.3, 3.0],
                [side * 17.2, 28.5, 2.2, 3.0, 3.1, 2.8],
                [side * 20.0, 21.0, 1.8, 2.7, 2.7, 2.4],
                [side * 18.4, 15.0, 1.4, 2.0, 2.0, 1.8],
                [side * 20.6, 13.5, 1.0, 1.1, 1.1, 1.0],
            ],
            (t, _x, y, z) => {
                const isBandHi = (Math.abs(y - 38) <= 1.2 || Math.abs(y - 23) <= 1.2) && z < 2;
                if (isBandHi) return HAIR.highlight;
                if (z > 2.8) return HAIR.shadow;
                return t > 0.78 ? HAIR.tipGlow : t > 0.45 ? HAIR.base : HAIR.light;
            },
        );
        // Lighter curling inner twin strand (stays strictly |x| >= 14.2, completely clear of arms & cape!)
        paintHairRibbon(
            g,
            [
                [side * 15.6, 32.5, -1.0, 1.7, 1.8, 1.6],
                [side * 14.8, 24.5, -0.6, 1.6, 1.6, 1.5],
                [side * 16.2, 18.0, 0.0, 1.35, 1.4, 1.25],
                [side * 14.8, 14.0, 0.2, 0.9, 0.9, 0.85],
            ],
            (t) => (t < 0.4 ? HAIR.base : t < 0.75 ? HAIR.mid : HAIR.tipGlow),
        );

        // Gothic black ribbon bow tied high at each twintail
        const bx = side * 14.0;
        const by = 46.2;
        for (let dx = -3; dx <= 3; dx++) {
            for (let dy = -3; dy <= 3; dy++) {
                if (Math.abs(dx) <= 1 && Math.abs(dy) >= 2) continue;
                if (Math.abs(dx) === 3 && Math.abs(dy) === 3) continue;
                for (let dz = -2; dz <= 1; dz++) {
                    const col = Math.abs(dx) <= 1 && Math.abs(dy) <= 1 ? OBSIDIAN_DARK : dy >= 1 ? OBSIDIAN_HI : OBSIDIAN;
                    g.set(Math.round(bx + dx), Math.round(by + dy), Math.round(-2.0 + dz), col);
                }
            }
        }

        // Symmetrical sculpted gothic bat wings flaring cleanly outside BOTH twintails
        for (let dx = 16; dx <= 25; dx++) {
            const t = (dx - 16) / 9;
            const topY = Math.round(43.2 - t * 3.4);
            const scalloped = Math.sin(t * Math.PI * 2.6) > 0.15 ? 0 : 2;
            const botY = Math.round(37.6 - t * 1.0 + scalloped);
            for (let y = botY; y <= topY; y++) {
                const isBone = y >= topY - 1 || dx === 20 || dx === 25;
                g.set(side * dx, y, -2, isBone ? '#51446b' : '#261e36');
                g.set(side * dx, y, -1, isBone ? '#392f4d' : OBSIDIAN_DARK);
            }
        }
    }

    // 8. Watertight solid-core inverse-rotated gothic crown seated snugly on hair (-X)
    const cx = -6.6;
    const cy = 48.8;
    const cz = -2.0;
    const ctilt = -0.22;
    const cc = Math.cos(ctilt);
    const cs = Math.sin(ctilt);
    for (let wx = -18; wx <= 3; wx++) {
        for (let wy = 45; wy <= 62; wy++) {
            for (let wz = -9; wz <= 5; wz++) {
                const dx0 = wx - cx;
                const dy0 = wy - cy;
                const lz = wz - cz;
                const lx = dx0 * cc - dy0 * cs;
                const ly = dx0 * cs + dy0 * cc;
                if (ly < -0.5 || ly > 10.0) continue;
                const r = Math.hypot(lx, lz);
                const maxR = 5.4 + ly * 0.12;
                const minR = ly > 4.8 ? maxR - 2.2 : 0;
                if (r > maxR || r < minR) continue;

                let col = '#352e47';
                let emissive = false;
                if (ly <= 1.2) {
                    col = GOLD;
                } else if (ly <= 4.4) {
                    const isVelvetInner = r < maxR - 1.5;
                    col = isVelvetInner ? '#6e1c36' : ly >= 3.8 ? GOLD : '#3b334f';
                    if (!isVelvetInner && lz <= -3.0 && Math.abs(lx) <= 2.3 && ly >= 1.2 && ly <= 4.0) {
                        const er = Math.hypot(lx, ly - 2.55);
                        const isRing = er >= 0.8 && er <= 1.85;
                        const isSlash = Math.abs(lx - (ly - 2.55) * 1.1) <= 0.52 && er <= 2.0;
                        if (isRing || isSlash) {
                            col = GOLD_HI;
                            emissive = true;
                        }
                    }
                } else {
                    const ang = Math.atan2(lx, -lz);
                    const wave = Math.cos(ang * 5);
                    const centerBoost = Math.abs(ang) < 0.55 ? 2.0 : 0;
                    const spireMaxY = 5.0 + (wave * 0.5 + 0.5) * 3.1 + centerBoost;
                    if (ly > spireMaxY) continue;
                    const isTip = ly >= spireMaxY - 1.1;
                    col = isTip ? GOLD_HI : (ly >= spireMaxY - 1.9 ? GOLD : '#473d5e');
                    emissive = isTip;
                }
                g.set(wx, wy, wz, col, emissive);
            }
        }
    }

    // 9. Soaring curved golden ahoge arching high up & viewer's LEFT (+X)
    paintTube(
        g,
        [
            [1.2, 50.4, 0, 1.35],
            [2.4, 54.6, 0, 1.5],
            [4.8, 58.8, 0, 1.7],
            [7.2, 62.0, 0, 1.7],
            [4.2, 63.4, 0, 1.6],
            [0.4, 62.6, 0, 1.35],
            [-1.8, 60.2, 0, 1.0],
        ],
        (t, _x, y, z) => (
            z > 0.6 ? HAIR.shadow :
            t > 0.28 && t < 0.72 && y > 58 ? HAIR.highlight :
            t > 0.2 && t < 0.78 ? HAIR.light : HAIR.base
        ),
    );

    return g.buildAtResolution(resolutionScale, V_HD, V_HD, V_HD, 0, -0.5, 0, true);
}

/**
 * V6 Enemy: 飞飞鼠 (`faker-squirrel.png`) at V_HD = 0.022.
 * Streamlined bouncy pear rodent silhouette (trims excess bulk for cuter Q-proportion!),
 * big round black glasses with bright white eyes, charcoal flat cap with +X white accent,
 * rosy oval cheeks, bushy mustache, two buck teeth, oval chest spot, & bouncy boxing fists!
 */
export function buildSquirrelGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const FUR = '#8c8180';
    const FUR_HI = '#a39795';
    const FUR_SHADE = '#63595c';
    const FUR_DEEP = '#473f45';
    const BELLY = '#f5e2cf';
    const BELLY_SHADE = '#dec5b0';
    const CHEEK = '#d4a39e';
    const CAP = '#2c2936';
    const CAP_HI = '#423e52';
    const CAP_DARK = '#191722';

    // 1. Cute spread 3-toe rodent feet grounded at y = 0 (y = 0..2)
    for (const side of [-1, 1] as const) {
        const fx = side * 6;
        for (let dx = -3; dx <= 3; dx++) {
            for (let z = -6; z <= 3; z++) {
                if (Math.abs(dx) === 3 && (z <= -4 || z >= 2)) continue;
                const toeGap = z <= -4 && (dx === -1 || dx === 1);
                if (toeGap) continue;
                g.set(fx + dx, 0, z, '#7d6966');
                g.set(fx + dx, 1, z, '#c4a69b');
                if (z >= -3 && Math.abs(dx) <= 2) g.set(fx + dx, 2, z, '#d6b8ac');
            }
        }
    }

    // 2. Cute bouncy round pear body & cream belly with oval chest spot (y = 2..40, rounder cute Q-hamster!)
    for (let y = 2; y <= 40; y++) {
        const t = (y - 2) / 38;
        const bellyBulge = Math.sin(Math.min(1, t * 1.18) * Math.PI * 0.86);
        const rx = 10.6 + bellyBulge * 5.2 - Math.max(0, t - 0.56) * 4.5;
        const rz = 8.8 + bellyBulge * 4.2 - Math.max(0, t - 0.56) * 3.6;
        for (let x = -16; x <= 16; x++) {
            for (let z = -13; z <= 13; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const ax = Math.abs(x);
                const bellyHalfW = y <= 17 ? 9.8 : Math.max(5.2, 9.8 - (y - 17) * 0.24);
                const isBelly = z < -1 && ax <= bellyHalfW && y >= 4 && y <= 25;
                const isFaceMask = z <= -4 && ax <= 8 && y >= 25 && y <= 39;
                if (isBelly || isFaceMask) {
                    g.set(x, y, z, r2 > 0.78 && y <= 25 ? BELLY_SHADE : BELLY);
                } else {
                    const col = z > 5 ? FUR_SHADE : (x + y) % 5 === 0 ? FUR_HI : FUR;
                    g.set(x, y, z, col);
                }
            }
        }
        // Signature charcoal oval chest spot on front belly (y = 17..21)
        if (y >= 17 && y <= 21) {
            const halfW = y === 17 || y === 21 ? 3 : 4;
            for (let x = -halfW; x <= halfW; x++) {
                for (let z = -13; z <= -3; z++) {
                    if (g.has(x, y, z)) { g.set(x, y, z, '#635b5e'); break; }
                }
            }
        }
    }

    // 3. Cute chunky boxing arms & paws
    paintTube(
        g,
        [[13.4, 20, -1.5, 2.7], [13.0, 18.0, -7.0, 2.5], [9.0, 18.8, -10.8, 2.4]],
        (t, _x, y) => (t > 0.65 ? (y < 18.0 ? '#c4a69b' : '#e0c2b6') : FUR),
    );
    paintTube(
        g,
        [[-13.4, 20, -1.5, 2.7], [-16.0, 20.8, -5.5, 2.5], [-16.6, 23.0, -8.2, 2.4]],
        (t, _x, y) => (t > 0.65 ? (y < 22.2 ? '#c4a69b' : '#e0c2b6') : FUR),
    );

    // 4. Flush cream eye plane, rosy cheeks, mustache, buck teeth & big bright eyes in round glasses
    for (let x = -9; x <= 9; x++) {
        for (let y = 31; y <= 39; y++) {
            g.set(x, y, -9, BELLY);
            g.del(x, y, -10);
            g.del(x, y, -11);
        }
    }
    for (const side of [-1, 1] as const) {
        fillEllipsoid(g, side * 10.2, 30.0, -7.5, 2.5, 2.4, 1.8, () => CHEEK);
    }

    fillEllipsoid(g, 0, 28.8, -9.8, 4.8, 4.0, 1.9, (_x, y) => (y < 26 ? BELLY_SHADE : BELLY));
    for (let x = -2; x <= 2; x++) {
        for (let y = 31; y <= 33; y++) {
            if (Math.abs(x) === 2 && y === 31) continue;
            g.set(x, y, -12, y === 31 && Math.abs(x) === 1 ? '#3b3538' : '#635c5e');
        }
    }
    for (const [wx, wy] of [[-4, 30], [-3, 31], [4, 30], [3, 31]] as const) {
        g.set(wx, wy, -11, '#4f484a');
    }
    for (const side of [-1, 1] as const) {
        paintTube(
            g,
            [[side * 1.1, 29.6, -12.0, 1.2], [side * 3.5, 29.2, -11.8, 1.4], [side * 5.6, 28.2, -11.0, 1.2]],
            (_t, _x, y) => (y >= 29.9 ? '#595154' : '#3d373b'),
        );
    }
    for (let x = -2; x <= 2; x++) {
        for (let y = 25; y <= 28; y++) {
            if (Math.abs(x) === 2 && y === 25) continue;
            g.set(x, y, -11, y <= 26 && Math.abs(x) <= 1 ? '#d46e78' : '#3d2229');
        }
    }
    g.set(-1, 28, -11, WHITE, true);
    g.set(1, 28, -11, WHITE, true);
    g.set(-1, 27, -11, WHITE, true);
    g.set(1, 27, -11, WHITE, true);

    // Big bright-white cartoon eyes & crisp round black glasses
    for (const side of [-1, 1] as const) {
        const ecx = side * 4.8;
        const ecy = 36.2;
        for (let dx = -4; dx <= 4; dx++) {
            for (let dy = -4; dy <= 4; dy++) {
                const d = Math.hypot(dx, dy);
                const x = Math.round(ecx + dx);
                const y = Math.round(ecy + dy);
                if (d <= 2.9) g.set(x, y, -9, '#ffffff', true);
                if (d >= 3.0 && d <= 3.9) g.set(x, y, -10, '#181622');
            }
        }
        const px = side > 0 ? 4 : -6;
        for (let ox = 0; ox <= 1; ox++) {
            for (let oy = 0; oy <= 1; oy++) {
                g.set(px + ox, 35 + oy, -9, '#14121c');
            }
        }
        g.set(px + 1, 37, -9, '#ffffff', true);
        for (let z = -9; z <= -2; z++) {
            g.set(side * 11, 36, z, '#181622');
            g.set(side * 11, 37, z, '#181622');
        }
    }
    for (let x = -2; x <= 2; x++) {
        g.set(x, 37, -10, '#181622');
    }

    // 5. Big cute round rodent ears peeking high above flat cap (y = 44..52)
    for (const side of [-1, 1] as const) {
        const ex = side * 8.0;
        fillEllipsoid(g, ex, 48.0, 0.5, 4.1, 4.2, 2.2, (x, y, z) => {
            const dist = Math.hypot(x - ex, y - 47.8);
            if (z < 0 && dist <= 2.5) return BELLY;
            return z > 1 ? FUR_SHADE : FUR;
        });
    }

    // 6. Charcoal flat cap + light-grey side accent patch on +X + visor + top button (y = 40..49)
    for (let y = 40; y <= 48; y++) {
        const t = (y - 40) / 8;
        const rx = 13.4 - t * t * 4.0;
        const rz = 11.4 - t * t * 3.4;
        for (let x = -14; x <= 14; x++) {
            for (let z = -12; z <= 12; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const isLightPatch = x >= 5 && y >= 42 && y <= 44 && z <= 2 && r2 > 0.60;
                const isSeam = x === 0 || z === 0;
                const col = isLightPatch ? '#e6e8f2' : y >= 47 ? CAP_HI : isSeam && y >= 44 ? CAP_DARK : CAP;
                g.set(x, y, z, col);
            }
        }
    }
    for (let x = -9; x <= 9; x++) {
        const maxVisorZ = Math.abs(x) <= 5 ? -13 : -12;
        for (let z = maxVisorZ; z <= -10; z++) {
            g.set(x, 40, z, CAP_DARK);
            g.set(x, 41, z, CAP);
        }
    }
    fillEllipsoid(g, 0, 49.0, 0, 1.7, 1.1, 1.7, () => CAP_DARK);

    // 7. Fluffy curled rodent tail behind (+Z, y = 7..25)
    paintTube(
        g,
        [
            [0, 8, 9.8, 2.6], [0, 11, 12.2, 3.0], [0, 15, 14.0, 3.3],
            [0, 19, 14.4, 3.5], [0, 23, 13.2, 3.1], [0, 25, 11.4, 2.6],
        ],
        (_t, _x, y, z) => (z < 12.5 && y > 14 ? FUR_HI : z > 14 ? FUR_DEEP : FUR),
    );

    return g.buildAtResolution(resolutionScale, V_HD, V_HD, V_HD, 0, -0.5, 0, true);
}

/** Build the high-detail 3D voxel model for any mascot hero id ('fish' | 'dragon' | 'book' | 'cat' | 'axe'). */
export function buildHeroVoxelGeometry(heroId: string, resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    switch (heroId) {
        case 'dragon':
        case 'chatgpt-dragon':
            return buildDragonGeometry(resolutionScale);
        case 'book':
        case 'claude-book':
            return buildBookGeometry(resolutionScale);
        case 'cat':
        case 'gemini-cat':
            return buildCatGeometry(resolutionScale);
        case 'axe':
        case 'grok-axe':
            return buildAxeGeometry(resolutionScale);
        case 'fish':
        default:
            return buildFishGeometry(resolutionScale);
    }
}

/** Lightweight half-resolution LOD wrapper for hero models. */
export function buildHeroLodGeometry(heroId: string): VoxelGeometryData {
    return buildHeroVoxelGeometry(heroId, 2);
}

/** Lightweight half-resolution LOD wrapper for squirrel enemy model. */
export function buildSquirrelLodGeometry(): VoxelGeometryData {
    return buildSquirrelGeometry(2);
}
