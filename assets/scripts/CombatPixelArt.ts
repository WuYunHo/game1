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
    | 'energyBeam';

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

function buildTunnelCeiling(): PixelBitmap {
    const rib = hexRgba('#08131c');
    const dark = hexRgba('#0c1e2b');
    const mid = hexRgba('#132c3d');
    const hi = hexRgba('#1d4157');

    return tileBitmap(16, 16, (x, y) => {
        if (y === 0 || y === 15) return rib;
        if (x === 0 || x === 15) return rib;
        if (x === 7 || x === 8) return dark;
        if (y === 1) return hi;
        return hash2(x, y) > 0.75 ? hi : mid;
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
    const core = hexRgba('#050d14', 190);
    const edge = hexRgba('#050d14', 105);
    return tileBitmap(16, 16, (x, y) => {
        const dx = (x - 7.5) / 6.8;
        const dy = (y - 7.5) / 5.0;
        const d = dx * dx + dy * dy;
        if (d <= 0.56) return core;
        if (d <= 0.96) return edge;
        return TRANSPARENT;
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

function buildLampGlow(): PixelBitmap {
    return tileBitmap(16, 16, (x, y) => {
        const dx = (x - 7.5) / 7.5;
        const dy = (y - 7.5) / 7.5;
        const d = dx * dx + dy * dy;
        if (d < 0.16) return hexRgba('#fff4bd', 135);
        if (d < 0.42) return hexRgba('#ffd15c', 82);
        if (d < 0.78) return hexRgba('#f29e38', 34);
        return TRANSPARENT;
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
    const gold = hexRgba('#e2b657');
    const cream = hexRgba('#fff6e8');
    return tileBitmap(16, 4, (x, y) => {
        if (y === 0 || y === 3) return black;
        const cell = Math.floor(x / 2) + (y === 2 ? 1 : 0);
        return cell % 2 === 0 ? gold : cream;
    });
}

/** Tileable vertical-scroll holographic gate curtain texture (white-tinted for per-gate color). */
function buildGateCurtain(): PixelBitmap {
    return tileBitmap(32, 32, (x, y) => {
        const edgeFade = Math.sin(((x + 0.5) / 32) * Math.PI);
        const sideGlow = Math.pow(Math.abs(x - 15.5) / 15.5, 2.2) * 0.45;
        const wave = 0.5 + 0.5 * Math.sin((y / 32) * Math.PI * 4 + Math.sin((x / 32) * Math.PI * 2) * 0.9);
        const scan = y % 4 === 0 ? 0.95 : y % 2 === 0 ? 0.52 : 0.28;
        const mote = ((x * 7 + y * 13) % 29 === 0) ? 0.6 : 0;
        const intensity = Math.min(1, (0.28 + wave * 0.48 + sideGlow + mote) * scan * (0.35 + 0.65 * edgeFade));
        const a = Math.round(intensity * 210);
        return [255, 255, 255, a];
    });
}

/** Tileable vertical-scroll arcane beam texture for weapon crates (white-tinted per tier). */
function buildEnergyBeam(): PixelBitmap {
    return tileBitmap(16, 32, (x, y) => {
        const nx = Math.abs(x - 7.5) / 7.5;
        const radial = Math.max(0, 1 - nx * nx);
        const streak = 0.45 + 0.55 * Math.sin(((y + x * 1.5) / 32) * Math.PI * 4);
        const core = nx < 0.28 ? 1.0 : 0.65;
        const a = Math.round(Math.min(1, radial * streak * core) * 200);
        return [255, 255, 255, a];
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
        tunnelCeiling: buildTunnelCeiling(),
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
    };
    return cachedBitmaps;
}
