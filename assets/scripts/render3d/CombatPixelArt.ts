/**
 * Pure TypeScript pixel-art bitmap builders for the 3D subway combat track.
 * No Cocos imports so unit tests can validate sizes and palettes directly.
 */

export type PixelBitmap = {
    width: number;
    height: number;
    /** Row-major RGBA8888 bytes (top-to-bottom). */
    data: Uint8Array;
};

export type Rgba = readonly [number, number, number, number];
export type PixelPalette = Record<string, Rgba>;

export type CombatPixelKey =
    | 'trackCenter'
    | 'trackSide'
    | 'platformCurb'
    | 'tunnelWall'
    | 'tunnelPillar'
    | 'tunnelCeiling'
    | 'tunnelCeilingRed'
    | 'tunnelCeilingYellow'
    | 'crate0'
    | 'crate1'
    | 'crate2'
    | 'shadow'
    | 'lamp'
    | 'lampGlow'
    | 'shot'
    | 'muzzle'
    | 'spark'
    | 'aggro'
    | 'exitGate'
    | 'startLine'
    | 'gateCurtain'
    | 'energyBeam'
    | 'roadDetail'
    | 'stoneDetail';

const TRANSPARENT: Rgba = [0, 0, 0, 0];

function hexRgba(hex: string, alpha = 255): Rgba {
    const clean = hex.startsWith('#') ? hex.slice(1) : hex;
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    return [r, g, b, alpha] as const;
}

export function rasterizeGrid(rows: readonly string[], palette: PixelPalette): PixelBitmap {
    const height = rows.length;
    const width = rows[0]?.length ?? 0;
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
        const row = rows[y];
        if (row.length !== width) {
            throw new Error(`Pixel grid row ${y} length ${row.length} !== ${width}`);
        }
        for (let x = 0; x < width; x++) {
            const ch = row[x];
            const rgba = ch === '.' ? TRANSPARENT : (palette[ch] ?? TRANSPARENT);
            const idx = (y * width + x) * 4;
            data[idx] = rgba[0];
            data[idx + 1] = rgba[1];
            data[idx + 2] = rgba[2];
            data[idx + 3] = rgba[3];
        }
    }
    return { width, height, data };
}

function tileBitmap(width: number, height: number, fn: (x: number, y: number) => Rgba): PixelBitmap {
    const data = new Uint8Array(width * height * 4);
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const [r, g, b, a] = fn(x, y);
            const idx = (y * width + x) * 4;
            data[idx] = r;
            data[idx + 1] = g;
            data[idx + 2] = b;
            data[idx + 3] = a;
        }
    }
    return { width, height, data };
}

function hash2(x: number, y: number): number {
    let n = (x * 374761393 + y * 668265263) ^ 0x5bf03635;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function buildTrackTile(center: boolean): PixelBitmap {
    const mortar = hexRgba('#152633');
    const base = center ? hexRgba('#31566c') : hexRgba('#254052');
    const mid = center ? hexRgba('#3b657d') : hexRgba('#2c4b5f');
    const hi = center ? hexRgba('#4f829c') : hexRgba('#3a6178');
    const dark = center ? hexRgba('#274759') : hexRgba('#1d3444');
    const railTrack = hexRgba('#1b3342');
    const railGlow = hexRgba('#4cd6cf');
    const railEdge = hexRgba('#78ebe2');

    return tileBitmap(16, 16, (x, y) => {
        if (center && (x === 7 || x === 8)) {
            const dash = (y >= 2 && y <= 5) || (y >= 10 && y <= 13);
            if (dash) return y === 2 || y === 10 ? railEdge : railGlow;
            return railTrack;
        }
        if (center && (x === 6 || x === 9)) return mortar;

        const course = Math.floor(y / 8);
        const offset = course % 2 === 1 ? 4 : 0;
        const bx = (x + offset) % 8;
        const by = y % 8;
        if (by === 0 || bx === 0) return mortar;
        if (by === 1) return hi;
        if (by === 7) return dark;
        return hash2(x + course * 17, y) > 0.72 ? mid : base;
    });
}

function buildPlatformCurb(): PixelBitmap {
    const black = hexRgba('#141414');
    const gold = hexRgba('#e2b657');
    const goldHi = hexRgba('#ffe58f');
    const curbDark = hexRgba('#223747');
    const slab = hexRgba('#1b303e');
    const slabHi = hexRgba('#2a485c');
    const mortar = hexRgba('#101e29');

    return tileBitmap(16, 16, (x, y) => {
        if (x === 0 || x === 3) return black;
        if (x === 1 || x === 2) {
            const stripe = Math.floor(y / 4) % 2 === 0;
            if (!stripe) return curbDark;
            return y % 4 === 0 ? goldHi : gold;
        }
        if (y % 8 === 0 || (x - 4) % 6 === 0) return mortar;
        if (y % 8 === 1) return slabHi;
        return hash2(x, y) > 0.78 ? slabHi : slab;
    });
}

function buildTunnelWall(): PixelBitmap {
    const mortar = hexRgba('#091620');
    const deep = hexRgba('#0f2432');
    const base = hexRgba('#153142');
    const mid = hexRgba('#1c4054');
    const hi = hexRgba('#295870');
    const moss = hexRgba('#276c69');
    const pipeEdge = hexRgba('#0b1822');
    const pipeMid = hexRgba('#274f63');
    const pipeHi = hexRgba('#498299');

    return tileBitmap(32, 32, (x, y) => {
        // Horizontal conduit pipe along mid-wall (rows 15..18)
        if (y === 15 || y === 18) return pipeEdge;
        if (y === 16) return x % 8 === 4 ? pipeEdge : pipeHi;
        if (y === 17) return x % 8 === 4 ? pipeEdge : pipeMid;

        const course = Math.floor(y / 8);
        const offset = course % 2 === 1 ? 8 : 0;
        const bx = (x + offset) % 16;
        const by = y % 8;
        if (by === 0 || bx === 0) return mortar;
        if (by === 1) return hi;
        if (by === 7) return deep;
        const n = hash2(x + course * 31, y);
        if (n > 0.94 && y > 19) return moss;
        if (n > 0.7) return mid;
        return base;
    });
}

function buildTunnelPillar(): PixelBitmap {
    const black = hexRgba('#0d1922');
    const dark = hexRgba('#172c3a');
    const base = hexRgba('#234154');
    const mid = hexRgba('#30576e');
    const hi = hexRgba('#487a94');
    const band = hexRgba('#13232e');
    const rivet = hexRgba('#7aa8bf');

    return tileBitmap(16, 32, (x, y) => {
        if (x === 0 || x === 15) return black;
        // Riveted iron collar bands
        if (y === 6 || y === 9 || y === 22 || y === 25) return black;
        if (y === 7 || y === 8 || y === 23 || y === 24) {
            if ((y === 7 || y === 23) && (x === 3 || x === 12)) return rivet;
            return y === 7 || y === 23 ? mid : band;
        }
        if (y === 0 || y === 31) return black;
        if (x <= 2) return dark;
        if (x >= 12) return hi;
        if (x >= 9) return mid;
        if (y % 6 === 0) return dark;
        return base;
    });
}

function buildTunnelCeiling(tint: readonly [number, number, number] = [0.56, 0.92, 1.18]): PixelBitmap {
    return tileBitmap(64, 64, (x, y) => {
        // Coffered subway vault panel with soft recessed bevels, central rib, and corner rivets
        const fx = (x + 0.5) / 64;
        const fy = (y + 0.5) / 64;
        const edgeX = Math.min(fx, 1 - fx);
        const edgeY = Math.min(fy, 1 - fy);
        const borderDist = Math.min(edgeX, edgeY);

        // Transverse & longitudinal structural ribs
        const isOuterRib = borderDist < 0.065;
        const isCenterRib = Math.abs(fx - 0.5) < 0.04;
        const isCrossRib = Math.abs(fy - 0.5) < 0.032;

        // Soft ambient occlusion curve away from ribs
        const cellX = (fx * 2) % 1;
        const cellY = (fy * 2) % 1;
        const dx = Math.min(cellX, 1 - cellX);
        const dy = Math.min(cellY, 1 - cellY);
        const ao = Math.min(1, Math.min(dx, dy) / 0.22);
        const softAo = ao * ao * (3 - 2 * ao);

        // Subtle ventilation louvers inside recessed coffers
        const louver = !isOuterRib && !isCenterRib && !isCrossRib
            && cellX > 0.22 && cellX < 0.78 && cellY > 0.22 && cellY < 0.78
            && (y % 4 === 0)
            ? -0.07 : 0;

        const grain = (hash2(Math.floor(x / 2), Math.floor(y / 2)) - 0.5) * 0.04;

        let lum: number;
        if (isOuterRib || isCenterRib || isCrossRib) {
            // Softly beveled structural rib
            const ribHighlight = (Math.abs(fx - 0.065) < 0.02 || Math.abs(fy - 0.065) < 0.02) ? 0.06 : 0;
            const rivet = ((x === 3 || x === 60) && (y % 16 === 8)) || ((y === 3 || y === 60) && (x % 16 === 8));
            lum = rivet ? 0.34 : 0.16 + ribHighlight + grain * 0.5;
        } else {
            lum = 0.14 + softAo * 0.13 + louver + grain;
        }

        const clamped = Math.max(0.06, Math.min(0.42, lum));
        const r = Math.min(255, Math.round(clamped * tint[0] * 255));
        const g = Math.min(255, Math.round(clamped * tint[1] * 255));
        const b = Math.min(255, Math.round(clamped * tint[2] * 255));
        return [r, g, b, 255] as const;
    });
}

function buildCrate(tier: 0 | 1 | 2): PixelBitmap {
    const tierColors: Record<0 | 1 | 2, { main: string; hi: string; dark: string }> = {
        0: { main: '#64c4ff', hi: '#c9f0ff', dark: '#2d6d9e' },
        1: { main: '#ffe566', hi: '#fff7ba', dark: '#b38824' },
        2: { main: '#ff9642', hi: '#ffd4a3', dark: '#a64d19' },
    };
    const tc = tierColors[tier];
    const palette: PixelPalette = {
        K: hexRgba('#141414'),
        B: hexRgba('#382559'),
        M: hexRgba('#543882'),
        L: hexRgba('#6d4ca3'),
        G: hexRgba('#e2b657'),
        H: hexRgba('#fff1a8'),
        C: hexRgba(tc.main),
        W: hexRgba(tc.hi),
        D: hexRgba(tc.dark),
    };
    const grid = [
        '..KKKKKKKKKKKKKKKKKKKK..',
        '.KWWWWWWWWWWWWWWWWWWWWK.',
        '.KWCCCCCCCCCCCCCCCCCCWK.',
        '.KCCGGGGCCCCCCCCGGGGCCK.',
        '.KCCGHGGCCCCCCCCGGHGCCK.',
        '.KDDDDDDDDDDDDDDDDDDDDK.',
        '.KGGKKKKKKKKKKKKKKKKGGK.',
        '.KGHKMMMMMMCCMMMMMMKHGK.',
        '.KBBKMMMMMMCCMMMMMMKBBK.',
        '.KBBKMMLLLLWWLLLLMMKBBK.',
        '.KBBKMMLLLLWWLLLLMMKBBK.',
        '.KBBKCCCCWWWWWWCCCCKBBK.',
        '.KBBKCCCCWWWWWWCCCCKBBK.',
        '.KBBKMMDDDDCCDDDDMMKBBK.',
        '.KBBKMMMMMMCCMMMMMMKBBK.',
        '.KBBKMMMMMMCCMMMMMMKBBK.',
        '.KGGKBBBBBBCCBBBBBBKGGK.',
        '.KGHKBBBBBBCCBBBBBBKHGK.',
        '.KBBKKKKKKKKKKKKKKKKBBK.',
        '.KBBBBBBBBBCCBBBBBBBBBK.',
        '.KGGBBBBBBBCCBBBBBBBGGK.',
        '.KGHBBBBBBBCCBBBBBBBHGK.',
        '.KKKKKKKKKKKKKKKKKKKKKK.',
        '........................',
    ];
    return rasterizeGrid(grid, palette);
}

function buildShadow(): PixelBitmap {
    return tileBitmap(32, 32, (x, y) => {
        const dx = (x - 15.5) / 14.0;
        const dy = (y - 15.5) / 11.2;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 1) return TRANSPARENT;
        const t = 1 - Math.sqrt(d2);
        const smooth = t * t * (3 - 2 * t);
        const a = Math.round((0.18 * smooth + 0.58 * smooth * smooth) * 255);
        return [6, 15, 24, a] as const;
    });
}

function buildLamp(): PixelBitmap {
    const palette: PixelPalette = {
        K: hexRgba('#141414'),
        I: hexRgba('#2d4454'),
        S: hexRgba('#547b91'),
        O: hexRgba('#e08b2c'),
        G: hexRgba('#ffd966'),
        W: hexRgba('#fff7cc'),
    };
    const grid = [
        '......KKKK......',
        '.....KSSSSK.....',
        '....KIIIIIIK....',
        '....KKKKKKKK....',
        '...KIOOOOOOIK...',
        '...KOGGGGGGWK...',
        '...KOGWWWWGWK...',
        '...KOGWWWWGWK...',
        '...KOGWWWWGWK...',
        '...KOGGGGGGWK...',
        '...KIOOOOOOIK...',
        '....KKKKKKKK....',
        '.....KIIIIK.....',
        '......KIIK......',
        '......KSSK......',
        '.......KK.......',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
        '................',
    ];
    return rasterizeGrid(grid, palette);
}

/** Smooth pure-white dual-Gaussian radial glow (tinted cleanly by vertex/material color). */
function buildLampGlow(): PixelBitmap {
    return tileBitmap(64, 64, (x, y) => {
        const dx = (x - 31.5) / 30.5;
        const dy = (y - 31.5) / 30.5;
        const r2 = dx * dx + dy * dy;
        if (r2 >= 1) return TRANSPARENT;
        const edgeFade = 1 - r2;
        const core = Math.exp(-r2 * 7.5);
        const halo = Math.exp(-r2 * 2.6) * edgeFade;
        const intensity = Math.min(1, core * 0.62 + halo * 0.52);
        const a = Math.round(intensity * 235);
        return a > 0 ? ([255, 255, 255, a] as const) : TRANSPARENT;
    });
}

function buildShot(): PixelBitmap {
    const palette: PixelPalette = {
        O: [220, 240, 255, 190],
        C: [245, 252, 255, 240],
        W: [255, 255, 255, 255],
        T: [200, 230, 255, 120],
    };
    const grid = [
        '.......OO.......',
        '......OCCO......',
        '.....OCWWCO.....',
        '.....OCWWCO.....',
        '....OCWWWWCO....',
        '....OCWWWWCO....',
        '....OCWWWWCO....',
        '....OCWWWWCO....',
        '....OCWWWWCO....',
        '.....OCWWCO.....',
        '.....OCWWCO.....',
        '.....OCCCCC.....',
        '......OCCO......',
        '......OCCO......',
        '.......OO.......',
        '.......TT.......',
        '.......TT.......',
        '.......TT.......',
        '........T.......',
        '........T.......',
        '................',
        '................',
        '................',
        '................',
    ];
    return rasterizeGrid(grid, palette);
}

function buildMuzzle(): PixelBitmap {
    const palette: PixelPalette = {
        O: hexRgba('#ffaa3b', 220),
        G: hexRgba('#ffe66d', 255),
        W: hexRgba('#ffffff', 255),
    };
    const grid = [
        '...........OO...........',
        '..........OGGO..........',
        '....OO....OGGO....OO....',
        '....OGG..OGWWGO..GGO....',
        '.....OGGOGWWWWGOGGO.....',
        '..OOOOGWWWWWWWWWWGOOOO..',
        '.OGGGWWWWWWWWWWWWWWGGGO.',
        'OWWWWWWWWWWWWWWWWWWWWWWO',
        '.OGGGWWWWWWWWWWWWWWGGGO.',
        '..OOOOGWWWWWWWWWWGOOOO..',
        '.....OGGOGWWWWGOGGO.....',
        '....OGG..OGWWGO..GGO....',
        '....OO....OGGO....OO....',
        '..........OGGO..........',
        '...........OO...........',
        '........................',
    ];
    return rasterizeGrid(grid, palette);
}

function buildSpark(): PixelBitmap {
    const palette: PixelPalette = {
        O: hexRgba('#ff9a4d', 225),
        G: hexRgba('#ffe566', 255),
        W: hexRgba('#ffffff', 255),
    };
    const grid = [
        '.......OO.......',
        '.......GG.......',
        '..OO..OGGO..OO..',
        '..OG..GWWG..GO..',
        '...OGOGWWGOGO...',
        '....GGWWWWGG....',
        '.OOGWWWWWWWWGOO.',
        'OGGWWWWWWWWWWGGO',
        '.OOGWWWWWWWWGOO.',
        '....GGWWWWGG....',
        '...OGOGWWGOGO...',
        '..OG..GWWG..GO..',
        '..OO..OGGO..OO..',
        '.......GG.......',
        '.......OO.......',
        '................',
    ];
    return rasterizeGrid(grid, palette);
}

function buildAggro(): PixelBitmap {
    const palette: PixelPalette = {
        K: hexRgba('#141414'),
        R: hexRgba('#ff4a4a'),
        H: hexRgba('#ffd1b3'),
    };
    const grid = [
        '...KKKKKK...',
        '..KHHHHHHK..',
        '..KRRRRRRK..',
        '..KRRRRRRK..',
        '..KRRRRRRK..',
        '...KRRRRK...',
        '...KRRRRK...',
        '...KRRRRK...',
        '....KRRK....',
        '....KKKK....',
        '............',
        '...KKKKKK...',
        '..KHHHHHHK..',
        '..KRRRRRRK..',
        '...KKKKKK...',
        '............',
    ];
    return rasterizeGrid(grid, palette);
}

function buildExitGate(): PixelBitmap {
    const black = hexRgba('#141414');
    const frame = hexRgba('#294b5e');
    const gold = hexRgba('#e2b657');
    const goldHi = hexRgba('#fff0a8');
    const portal = hexRgba('#3ec6c0', 220);
    const core = hexRgba('#b8fff8', 240);

    return tileBitmap(32, 32, (x, y) => {
        if (x <= 1 || x >= 30 || y <= 1) {
            if (x === 0 || x === 31 || y === 0) return black;
            return gold;
        }
        if (x <= 4 || x >= 27 || y <= 5) {
            if (x === 4 || x === 27 || y === 5) return black;
            if (y === 2) return goldHi;
            return frame;
        }
        // Inner glowing cyan-white portal
        const dist = Math.abs(x - 15.5) / 11 + Math.abs(y - 19) / 14;
        if (dist < 0.55) return core;
        if (dist < 1.0) return portal;
        return hexRgba('#1e6e73', 200);
    });
}

function buildStartLine(): PixelBitmap {
    const black = hexRgba('#141414');
    const goldDark = hexRgba('#b88e3d');
    const gold = hexRgba('#e2b657');
    const goldHi = hexRgba('#ffe999');
    const cream = hexRgba('#fff6e8');
    const creamShade = hexRgba('#dfd2bf');
    return tileBitmap(64, 16, (x, y) => {
        if (y <= 1 || y >= 14) return black;
        const cellX = Math.floor(x / 8);
        const cellY = Math.floor((y - 2) / 6);
        const lx = x % 8;
        const ly = (y - 2) % 6;
        const isGold = (cellX + cellY) % 2 === 0;
        if (isGold) {
            if (ly === 0 || lx === 0) return goldHi;
            if (ly === 5 || lx === 7) return goldDark;
            return gold;
        }
        if (ly === 5 || lx === 7) return creamShade;
        return cream;
    });
}

/**
 * Fine 128x128 neutral micro-paving detail map (covers 2.35m -> 1.84cm texel pitch, matching hero voxel scale).
 * Modulates baked vertex colors softly (luminance ~0.83..1.00, compensated by colorScale 1.08)
 * to add crisp hero-scale paving bevels and stone grain with zero extra geometry.
 */
function buildRoadDetail(): PixelBitmap {
    return tileBitmap(128, 128, (x, y) => {
        // 16px x 16px (~29cm) dressed stone pavers split into staggered courses with 1.84cm micro-bevels
        const row = Math.floor(y / 16);
        const sx = (x + (row % 2 === 1 ? 8 : 0)) % 128;
        const bx = sx % 16;
        const by = y % 16;
        const cellId = Math.floor(sx / 16) + row * 17;

        const isGrout = bx === 0 || by === 0;
        const isHiBevel = !isGrout && (bx === 1 || by === 1);
        const isLoBevel = !isGrout && (bx === 15 || by === 15);
        const blockTint = (hash2(cellId, row) - 0.5) * 0.048;
        const fineGrain = (hash2(x, y) - 0.5) * 0.042;
        const microSpeck = hash2(x * 3 + 7, y * 5 + 11) > 0.93 ? 0.032 : 0;

        let lum = 0.925 + blockTint + fineGrain + microSpeck;
        if (isGrout) lum = 0.825 + fineGrain * 0.4;
        else if (isHiBevel) lum += 0.042;
        else if (isLoBevel) lum -= 0.036;

        const c = Math.max(0.76, Math.min(1.0, lum));
        return [
            Math.round(c * 0.985 * 255),
            Math.round(c * 0.995 * 255),
            Math.round(c * 255),
            255,
        ] as const;
    });
}

/**
 * Fine 128x128 neutral architectural ashlar stonework detail map (2.35m -> 1.84cm texel pitch).
 * Adds crisp chiseled sub-blocks, subtle bevels, and micro-grain across walls, arches, and pillars.
 */
function buildStoneDetail(): PixelBitmap {
    return tileBitmap(128, 128, (x, y) => {
        // Staggered 16px x 8px (~29cm x 14.7cm) fine chiseled stone courses
        const course = Math.floor(y / 8);
        const sx = (x + (course % 2 === 1 ? 8 : 0)) % 128;
        const bx = sx % 16;
        const by = y % 8;
        const blockId = Math.floor(sx / 16) + course * 23;

        const isMortar = bx === 0 || by === 0;
        const isTopEdge = !isMortar && by === 1;
        const isBotEdge = !isMortar && by === 7;
        const blockVar = (hash2(blockId, course) - 0.5) * 0.055;
        const fineGrain = (hash2(x + 19, y + 31) - 0.5) * 0.046;
        const chisel = !isMortar && (bx === 4 || bx === 11) && by >= 2 && by <= 5
            ? (hash2(blockId, bx) - 0.5) * 0.025
            : 0;

        let lum = 0.925 + blockVar + fineGrain + chisel;
        if (isMortar) lum = 0.82 + fineGrain * 0.35;
        else if (isTopEdge) lum += 0.044;
        else if (isBotEdge) lum -= 0.038;

        const c = Math.max(0.76, Math.min(1.0, lum));
        return [
            Math.round(c * 0.985 * 255),
            Math.round(c * 0.995 * 255),
            Math.round(c * 255),
            255,
        ] as const;
    });
}

/** Tileable vertical-scroll holographic gate curtain texture (white-tinted for per-gate color). */
function buildGateCurtain(): PixelBitmap {
    return tileBitmap(64, 64, (x, y) => {
        const u = (x + 0.5) / 64;
        const v = (y + 0.5) / 64;
        const edgeFade = Math.pow(Math.sin(u * Math.PI), 0.75);
        const nx = (u - 0.5) * 2;
        const sideGlow = Math.pow(Math.abs(nx), 2.4) * 0.36;
        const waveA = 0.5 + 0.5 * Math.sin(v * Math.PI * 4 + Math.sin(u * Math.PI * 2) * 0.9);
        const waveB = 0.5 + 0.5 * Math.sin(v * Math.PI * 8 - u * Math.PI * 2);
        const softScan = 0.72 + 0.28 * Math.sin(v * Math.PI * 16);
        const shimmer = Math.pow(0.5 + 0.5 * Math.sin(u * Math.PI * 6 + v * Math.PI * 4), 4) * 0.22;
        const intensity = Math.min(1, (0.20 + waveA * 0.38 + waveB * 0.16 + sideGlow + shimmer) * softScan * edgeFade);
        const a = Math.round(intensity * 205);
        return [255, 255, 255, a] as const;
    });
}

/** Tileable vertical-scroll arcane beam texture for weapon crates (white-tinted per tier). */
function buildEnergyBeam(): PixelBitmap {
    return tileBitmap(32, 64, (x, y) => {
        const u = (x + 0.5) / 32;
        const v = (y + 0.5) / 64;
        const nx = (u - 0.5) * 2;
        const radial = Math.exp(-nx * nx * 3.4) * Math.max(0, 1 - nx * nx);
        const streakA = 0.52 + 0.48 * Math.sin((v * 2 + u * 0.9) * Math.PI * 2);
        const streakB = 0.65 + 0.35 * Math.sin((v * 4 - u * 1.1) * Math.PI * 2);
        const core = 0.68 + 0.32 * Math.exp(-nx * nx * 12);
        const a = Math.round(Math.min(1, radial * streakA * streakB * core) * 195);
        return [255, 255, 255, a] as const;
    });
}

let cachedBitmaps: Record<CombatPixelKey, PixelBitmap> | null = null;

export function getCombatPixelBitmaps(): Record<CombatPixelKey, PixelBitmap> {
    if (cachedBitmaps) return cachedBitmaps;
    cachedBitmaps = {
        trackCenter: buildTrackTile(true),
        trackSide: buildTrackTile(false),
        platformCurb: buildPlatformCurb(),
        tunnelWall: buildTunnelWall(),
        tunnelPillar: buildTunnelPillar(),
        tunnelCeiling: buildTunnelCeiling([0.56, 0.92, 1.18]),
        tunnelCeilingRed: buildTunnelCeiling([1.14, 0.50, 0.52]),
        tunnelCeilingYellow: buildTunnelCeiling([1.22, 0.96, 0.50]),
        crate0: buildCrate(0),
        crate1: buildCrate(1),
        crate2: buildCrate(2),
        shadow: buildShadow(),
        lamp: buildLamp(),
        lampGlow: buildLampGlow(),
        shot: buildShot(),
        muzzle: buildMuzzle(),
        spark: buildSpark(),
        aggro: buildAggro(),
        exitGate: buildExitGate(),
        startLine: buildStartLine(),
        gateCurtain: buildGateCurtain(),
        energyBeam: buildEnergyBeam(),
        roadDetail: buildRoadDetail(),
        stoneDetail: buildStoneDetail(),
    };
    return cachedBitmaps;
}
