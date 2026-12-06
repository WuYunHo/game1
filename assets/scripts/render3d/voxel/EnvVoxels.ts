import { VoxelGrid, hashInt, type VoxelGeometryData } from './VoxelGrid';

export type TunnelThemeId = 'blue' | 'red' | 'yellow';
export const TUNNEL_THEME_IDS: readonly TunnelThemeId[] = Object.freeze(['blue', 'red', 'yellow']);

function clamp01(v: number): number {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}

type StonePalette = {
    dark: readonly [string, string, string, string, string];
    main: readonly [string, string, string, string, string, string];
};

const STONE_PALETTES: Record<TunnelThemeId, StonePalette> = {
    blue: {
        dark: ['#274558', '#223d4f', '#1d3545', '#182e3d', '#142735'],
        main: ['#3c667e', '#355c73', '#2e5268', '#28485c', '#223f52', '#1d3748'],
    },
    red: {
        dark: ['#3d1e24', '#33181d', '#291317', '#210f12', '#1a0b0e'],
        main: ['#5b2f36', '#4f282e', '#442228', '#391c21', '#2f161b', '#261216'],
    },
    yellow: {
        dark: ['#634a27', '#553f20', '#48351b', '#3c2b15', '#302210'],
        main: ['#947441', '#856738', '#755a30', '#664e29', '#574222', '#49371c'],
    },
};

/**
 * 6-step harmonized masonry palette per scene theme with optional vertical height shift.
 * Narrower adjacent value steps avoid harsh blocky contrast while keeping crisp voxel relief.
 */
function stoneTone(
    x: number,
    y: number,
    z: number,
    dark = false,
    heightT = 0.5,
    theme: TunnelThemeId = 'blue',
): string {
    const h = hashInt(x, y, z);
    const lift = (heightT - 0.5) * 0.14;
    const t = clamp01(h + lift);
    const pal = STONE_PALETTES[theme];
    if (dark) {
        if (t > 0.82) return pal.dark[0];
        if (t > 0.60) return pal.dark[1];
        if (t > 0.38) return pal.dark[2];
        if (t > 0.18) return pal.dark[3];
        return pal.dark[4];
    }
    if (t > 0.86) return pal.main[0];
    if (t > 0.68) return pal.main[1];
    if (t > 0.48) return pal.main[2];
    if (t > 0.28) return pal.main[3];
    if (t > 0.12) return pal.main[4];
    return pal.main[5];
}

const ARCH_THEME_COLORS: Record<TunnelThemeId, {
    plinthTop: string;
    plinthStep: string;
    collarRivet: string;
    collarRim: string;
    collarBody: string;
    collarBolt: string;
    capTrim: string;
    capCrown: string;
    capBase: string;
    keyCore: string;
    keyMid: string;
    keyEdge: string;
    keyCoreEmissive: boolean;
    voussoirA: string;
    voussoirB: string;
    voussoirInnerA: string;
    voussoirInnerB: string;
}> = {
    blue: {
        plinthTop: '#3b647b',
        plinthStep: '#2e5166',
        collarRivet: '#a2c4d4',
        collarRim: '#2c4c60',
        collarBody: '#1b3140',
        collarBolt: '#5a849b',
        capTrim: '#c29a50',
        capCrown: '#3c657c',
        capBase: '#2d5065',
        keyCore: '#f6dc8e',
        keyMid: '#cfa44e',
        keyEdge: '#ad8336',
        keyCoreEmissive: false,
        voussoirA: '#457189',
        voussoirB: '#386077',
        voussoirInnerA: '#375e74',
        voussoirInnerB: '#2e5166',
    },
    red: {
        plinthTop: '#5e3037',
        plinthStep: '#462228',
        collarRivet: '#ff9c66',
        collarRim: '#4a262c',
        collarBody: '#241216',
        collarBolt: '#cc5233',
        capTrim: '#d95b30',
        capCrown: '#63333b',
        capBase: '#452127',
        keyCore: '#ffe082',
        keyMid: '#ff6e30',
        keyEdge: '#a82c1c',
        keyCoreEmissive: true,
        voussoirA: '#6b373f',
        voussoirB: '#4a252b',
        voussoirInnerA: '#542a31',
        voussoirInnerB: '#3c1d22',
    },
    yellow: {
        plinthTop: '#9c7a45',
        plinthStep: '#7c5f33',
        collarRivet: '#fff0a6',
        collarRim: '#d9ad42',
        collarBody: '#2b4d6e', // Lapis-lazuli royal inlay band
        collarBolt: '#f0c756',
        capTrim: '#f0c44d',
        capCrown: '#a88449',
        capBase: '#7c5e31',
        keyCore: '#fff7ba',
        keyMid: '#f2c144',
        keyEdge: '#b88321',
        keyCoreEmissive: true,
        voussoirA: '#a8844a',
        voussoirB: '#876736',
        voussoirInnerA: '#8f6e3b',
        voussoirInnerB: '#73572d',
    },
};

/**
 * Ornate fine-voxel subway arch bay (V = 0.095m): chamfered fluted stone pillars,
 * stepped base plinths, flared capitals, smooth elliptical voussoir arch,
 * and sculpted themed keystone. Hanging lanterns are merged separately at hero scale (V = 0.044m).
 * Width ~9.8m (X in [-4.9..4.9]), height ~5.0m, Z centered around 0.
 */
export function buildArchBayGeometry(theme: TunnelThemeId = 'blue'): VoxelGeometryData {
    const g = new VoxelGrid();
    const V = 0.095;
    const ac = ARCH_THEME_COLORS[theme];

    // Pillars at x = ±50 (approx ±4.75m), sitting on platform (y = 5..52)
    for (const side of [-1, 1]) {
        const cx = side * 50;
        const cz = 0;

        // 3-tier stepped chamfered base plinth (y = 5..11)
        for (let y = 5; y <= 11; y++) {
            const rad = y <= 7 ? 4 : 3;
            const ht = (y - 5) / 48;
            for (let dx = -rad; dx <= rad; dx++) {
                for (let dz = -rad; dz <= rad; dz++) {
                    if (Math.abs(dx) === rad && Math.abs(dz) === rad) continue;
                    const hex = y === 11
                        ? ac.plinthTop
                        : y === 8 && (Math.abs(dx) === 3 || Math.abs(dz) === 3)
                            ? ac.plinthStep
                            : stoneTone(side * 3 + Math.floor(dx / 2), Math.floor(y / 2), 1, y <= 7, ht, theme);
                    g.set(cx + dx, y, cz + dz, hex);
                }
            }
        }

        // Chamfered & fluted stone column shaft (y = 12..33)
        for (let y = 12; y <= 33; y++) {
            const isCollar = y === 18 || y === 19 || y === 30 || y === 31;
            const drum = Math.floor(y / 5);
            const ht = (y - 5) / 48;
            for (let dx = -3; dx <= 3; dx++) {
                for (let dz = -3; dz <= 3; dz++) {
                    if (Math.abs(dx) === 3 && Math.abs(dz) === 3) continue;
                    // Fine vertical fluting grooves on pillar faces (red keeps forged iron ribs, blue/yellow fluted)
                    const groove = !isCollar && theme !== 'red'
                        && ((dx === 0 && Math.abs(dz) === 3) || (dz === 0 && Math.abs(dx) === 3));
                    if (groove) continue;
                    if (isCollar) {
                        const rivet = (Math.abs(dx) === 2 && Math.abs(dz) === 3) || (Math.abs(dz) === 2 && Math.abs(dx) === 3);
                        const rim = y === 19 || y === 31;
                        g.set(
                            cx + dx,
                            y,
                            cz + dz,
                            rivet ? ac.collarRivet : rim ? ac.collarRim : ac.collarBody,
                            theme === 'red' && rivet,
                        );
                    } else if (theme === 'red' && ((dx === 0 && Math.abs(dz) === 3) || (dz === 0 && Math.abs(dx) === 3))) {
                        // Heavy forged-iron vertical reinforcement rib on lava mine pillars
                        g.set(cx + dx, y, cz + dz, y % 4 === 0 ? '#5c3035' : '#261418');
                    } else {
                        g.set(cx + dx, y, cz + dz, stoneTone(side * 5 + Math.sign(dx), drum, 2, false, ht, theme));
                    }
                }
            }
            if (isCollar && (y === 18 || y === 30)) {
                g.set(cx - 3, y, cz - 2, ac.collarBolt);
                g.set(cx + 3, y, cz - 2, ac.collarBolt);
            }
        }

        // Flared multi-step stone pillar capital & themed frieze (y = 34..37)
        for (let y = 34; y <= 37; y++) {
            const rad = y === 37 ? 4 : 3;
            for (let dx = -rad; dx <= rad; dx++) {
                for (let dz = -3; dz <= 3; dz++) {
                    if (Math.abs(dx) === rad && Math.abs(dz) === 3) continue;
                    const isTrim = y === 35 && (Math.abs(dx) === 3 || Math.abs(dz) === 3);
                    const isCrown = y === 37;
                    g.set(cx + dx, y, cz + dz, isTrim ? ac.capTrim : isCrown ? ac.capCrown : ac.capBase);
                }
            }
        }
    }

    // Smooth elliptical stone arch across x = -51..+51 with alternating voussoirs & sculpted keystone
    for (let ix = -51; ix <= 51; ix++) {
        const normX = Math.abs(ix) / 50;
        const archUnder = Math.round(35 + Math.sqrt(Math.max(0, 1 - normX * normX)) * 12.8);
        const topY = 53;
        const isKeystone = Math.abs(ix) <= (theme === 'yellow' ? 4 : 3);
        const voussoir = Math.floor((ix + 54) / 4);

        for (let y = archUnder; y <= topY; y++) {
            const depth = y <= archUnder + 1 || y >= 51 ? 3 : 2;
            const ht = (y - 5) / 48;
            for (let dz = -depth; dz <= depth; dz++) {
                if (y === topY && Math.abs(dz) === 3) continue;
                if (y === archUnder && Math.abs(dz) === 3 && Math.abs(ix) % 2 === 1) continue;
                let hex: string;
                let emissive = false;
                if (isKeystone && y <= archUnder + 5) {
                    const isCore = y >= archUnder + 1 && y <= archUnder + 3 && Math.abs(ix) <= (theme === 'yellow' ? 2 : 1);
                    if (isCore) {
                        hex = ac.keyCore;
                        emissive = ac.keyCoreEmissive;
                    } else if (y === archUnder || y === archUnder + 4 || (theme === 'yellow' && Math.abs(ix) === 3)) {
                        hex = ac.keyMid;
                    } else {
                        hex = ac.keyEdge;
                    }
                } else if (y === archUnder) {
                    hex = voussoir % 2 === 0 ? ac.voussoirA : ac.voussoirB;
                } else if (y === archUnder + 1 && Math.abs(dz) >= 2) {
                    hex = voussoir % 2 === 0 ? ac.voussoirInnerA : ac.voussoirInnerB;
                } else {
                    hex = stoneTone(voussoir, Math.floor(y / 3), 0, y >= 50, ht, theme);
                }
                g.set(ix, y, dz, hex, emissive);
            }
        }
    }

    return g.build(V, V, V, 0, 0, 0, false, 8);
}

const LANTERN_THEME_COLORS: Record<TunnelThemeId, {
    barA: string;
    barB: string;
    barShade: string;
    plateBase: string;
    plateRivet: string;
    brace: string;
    chainDark: string;
    chainMid: string;
    capTop: string;
    capRim: string;
    mullion: string;
    glassTop: string;
    glassMid: string;
    glassBot: string;
    glassCore: string;
    trayBot: string;
    finial: string;
}> = {
    blue: {
        barA: '#476e84',
        barB: '#2a4658',
        barShade: '#1e3444',
        plateBase: '#1d3240',
        plateRivet: '#9ebfd1',
        brace: '#2c4a5d',
        chainDark: '#1c2d38',
        chainMid: '#2a4354',
        capTop: '#263f50',
        capRim: '#1a2c38',
        mullion: '#1c2f3d',
        glassTop: '#ffe89c',
        glassMid: '#ffd269',
        glassBot: '#e69b45',
        glassCore: '#fff8dc',
        trayBot: '#2b475a',
        finial: '#456a80',
    },
    red: {
        barA: '#66343a',
        barB: '#3d1e23',
        barShade: '#261216',
        plateBase: '#241115',
        plateRivet: '#ff9a66',
        brace: '#472329',
        chainDark: '#211013',
        chainMid: '#3d1f24',
        capTop: '#422026',
        capRim: '#241115',
        mullion: '#261216',
        glassTop: '#ffb86b',
        glassMid: '#ff6e36',
        glassBot: '#d9361e',
        glassCore: '#fff0c2',
        trayBot: '#472329',
        finial: '#8a3d33',
    },
    yellow: {
        barA: '#cfa042',
        barB: '#8f6926',
        barShade: '#5e4418',
        plateBase: '#543c16',
        plateRivet: '#fff0a6',
        brace: '#a3782c',
        chainDark: '#4d3714',
        chainMid: '#8a6524',
        capTop: '#9c732b',
        capRim: '#5c4218',
        mullion: '#5e4318',
        glassTop: '#fff3a1',
        glassMid: '#ffd54f',
        glassBot: '#e09a24',
        glassCore: '#ffffe0',
        trayBot: '#8f6926',
        finial: '#e8bd54',
    },
};

/**
 * Hero-scale (V = 0.044m) themed wall lantern:
 * - blue: wrought-iron scroll bracket & warm-glass hanging tunnel lantern
 * - red: heavy forged-iron forge cage lantern with fiery scarlet-amber core
 * - yellow: ornate gilded-bronze temple sun-lantern with bright honey-gold core
 * Centered on lantern core (0, 0, 0); bracket extends toward +X (rotate Y=180 for -X pillar).
 */
export function buildWallLanternGeometry(theme: TunnelThemeId = 'blue'): VoxelGeometryData {
    const g = new VoxelGrid();
    const V = 0.044;
    const lc = LANTERN_THEME_COLORS[theme];

    // Mounting bracket extending from pillar (+X = 11..12) to lantern (x = 0)
    for (let x = 0; x <= 11; x++) {
        g.set(x, 7, 0, x % 3 === 0 ? lc.barA : lc.barB);
        if (x >= 7) g.set(x, 6, 0, lc.barShade);
        if (x >= 10) {
            for (let y = 3; y <= 9; y++) g.set(x, y, 0, y === 6 ? lc.plateRivet : lc.plateBase);
        }
    }
    // Curved diagonal scroll brace under the bracket
    for (const [bx, by] of [[3, 6], [4, 5], [5, 5], [6, 4], [7, 4], [8, 3], [9, 3]] as const) {
        g.set(bx, by, 0, lc.brace);
    }
    // Hanging chain & stepped cap finial (y = 3..6)
    g.set(0, 6, 0, lc.chainDark);
    g.set(0, 5, 0, lc.chainMid);
    for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
            const d = Math.abs(dx) + Math.abs(dz);
            if (d <= 2) g.set(dx, 4, dz, lc.capTop);
            if (d <= 3) g.set(dx, 3, dz, lc.capRim);
        }
    }
    // Glowing multi-tone glass body with corner mullions (red adds mid-cage iron ring)
    for (let y = -2; y <= 2; y++) {
        for (let dx = -2; dx <= 2; dx++) {
            for (let dz = -2; dz <= 2; dz++) {
                const isCorner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
                const isRedCageBar = theme === 'red' && y === 0 && (Math.abs(dx) === 2 || Math.abs(dz) === 2) && (dx === 0 || dz === 0);
                if (isCorner || isRedCageBar) {
                    g.set(dx, y, dz, lc.mullion);
                    continue;
                }
                const outer = Math.abs(dx) === 2 || Math.abs(dz) === 2;
                if (outer) {
                    const hex = y >= 1 ? lc.glassTop : y === 0 ? lc.glassMid : lc.glassBot;
                    g.set(dx, y, dz, hex, true);
                } else {
                    g.set(dx, y, dz, lc.glassCore, true);
                }
            }
        }
    }
    // Stepped bottom tray & finial tip (y = -5..-3)
    for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
            const d = Math.abs(dx) + Math.abs(dz);
            if (d <= 3) g.set(dx, -3, dz, lc.capRim);
            if (d <= 1) g.set(dx, -4, dz, lc.trayBot);
        }
    }
    g.set(0, -5, 0, lc.finial);

    return g.build(V, V, V, 0, 0, 0);
}

const WALL_THEME_COLORS: Record<TunnelThemeId, {
    alcoveBot: string;
    alcoveMid: string;
    alcoveTop: string;
    alcoveBotEmissive: boolean;
    alcoveTopEmissive: boolean;
    grilleH: string;
    grilleV: string;
    frameBack: string;
    frameSill: string;
    frameJamb: string;
    dadoBack: string;
    dadoTop: string;
    dadoBot: string;
    foundJoint: string;
    corniceBack: string;
    corniceFace: string;
    mortar: string;
    pipeBotClamp: string;
    pipeBot: string;
    pipeTopClamp: string;
    pipeTop: string;
    clampOutBot: string;
    clampOutTop: string;
    pipe2Clamp: string;
    pipe2: string;
    baseAccentA: string;
    baseAccentB: string;
    baseAccentC: string;
    baseAccentEmissive: boolean;
    ceilRib: string;
    ceilPipeClamp: string;
    ceilPipe: string;
}> = {
    blue: {
        alcoveBot: '#122836',
        alcoveMid: '#102330',
        alcoveTop: '#0d1d29',
        alcoveBotEmissive: false,
        alcoveTopEmissive: false,
        grilleH: '#32556b',
        grilleV: '#28475b',
        frameBack: '#244153',
        frameSill: '#3d667e',
        frameJamb: '#32576d',
        dadoBack: '#1d3646',
        dadoTop: '#3a637a',
        dadoBot: '#29495d',
        foundJoint: '#172b38',
        corniceBack: '#1b3343',
        corniceFace: '#2e5267',
        mortar: '#1c3444',
        pipeBotClamp: '#1a303f',
        pipeBot: '#2f596f',
        pipeTopClamp: '#527f96',
        pipeTop: '#43758e',
        clampOutBot: '#213a4b',
        clampOutTop: '#6292aa',
        pipe2Clamp: '#b5904e',
        pipe2: '#735f48',
        baseAccentA: '#1d4d4d',
        baseAccentB: '#286a67',
        baseAccentC: '#3b8c85',
        baseAccentEmissive: false,
        ceilRib: '#31566c',
        ceilPipeClamp: '#5d8ca3',
        ceilPipe: '#244559',
    },
    red: {
        // Glowing molten furnace hearth visible behind iron bars
        alcoveBot: '#ff6e30',
        alcoveMid: '#b52b1c',
        alcoveTop: '#3d1316',
        alcoveBotEmissive: true,
        alcoveTopEmissive: false,
        grilleH: '#422026',
        grilleV: '#2b1418',
        frameBack: '#33181d',
        frameSill: '#6e363c',
        frameJamb: '#4f272d',
        dadoBack: '#291317',
        dadoTop: '#633138',
        dadoBot: '#422026',
        foundJoint: '#1c0c0f',
        corniceBack: '#261216',
        corniceFace: '#4d262c',
        mortar: '#241115',
        pipeBotClamp: '#2b1418',
        pipeBot: '#662b2b',
        pipeTopClamp: '#ff8a4c',
        pipeTop: '#943c35',
        clampOutBot: '#381a1f',
        clampOutTop: '#d95a36',
        pipe2Clamp: '#f08b43',
        pipe2: '#8c4226',
        // Glowing volcanic magma veins creeping up the dark foundation
        baseAccentA: '#7a1c14',
        baseAccentB: '#c9381c',
        baseAccentC: '#ff7b33',
        baseAccentEmissive: true,
        ceilRib: '#4f262d',
        ceilPipeClamp: '#cc5233',
        ceilPipe: '#472126',
    },
    yellow: {
        // Sunlit golden temple lattice window glowing warmly from above
        alcoveBot: '#6b4d1f',
        alcoveMid: '#a87c2d',
        alcoveTop: '#ffe07d',
        alcoveBotEmissive: false,
        alcoveTopEmissive: true,
        grilleH: '#a87d32',
        grilleV: '#7d5b24',
        frameBack: '#594220',
        frameSill: '#b58d46',
        frameJamb: '#8f6d35',
        dadoBack: '#4a361a',
        dadoTop: '#b08943',
        dadoBot: '#7a5d2e',
        foundJoint: '#362713',
        corniceBack: '#473419',
        corniceFace: '#8f6d36',
        mortar: '#423017',
        pipeBotClamp: '#4d3716',
        pipeBot: '#946e2b',
        pipeTopClamp: '#ffe078',
        pipeTop: '#c9993a',
        clampOutBot: '#63481d',
        clampOutTop: '#f0c451',
        pipe2Clamp: '#2f6587', // Lapis-gold temple trim accents
        pipe2: '#bd923a',
        // Golden drifting sand mounds along the temple corridor base
        baseAccentA: '#8f6b35',
        baseAccentB: '#b88f48',
        baseAccentC: '#dec076',
        baseAccentEmissive: false,
        ceilRib: '#856532',
        ceilPipeClamp: '#e6ba4c',
        ceilPipe: '#6e5225',
    },
};

/**
 * 3D relief tunnel side wall + ceiling haunch segment (one side, +X; rotate Y=180 for -X).
 * Adapts architectural details per theme:
 * - blue: deep-sea damp niche, iron grate, steel/bronze conduits, teal moss
 * - red: molten forge furnace alcove, superheated copper conduits, glowing magma cracks
 * - yellow: sunlit temple lattice alcove, gilded bronze rails, drifting golden sand mounds
 * Length = BAY_LEN (4.7m), voxel Z = 0..31 (step 0.146875m).
 */
export function buildWallBayGeometry(theme: TunnelThemeId = 'blue'): VoxelGeometryData {
    const g = new VoxelGrid();
    const VZ = 4.7 / 32;
    const VX = 0.14;
    const VY = 0.145;
    const wc = WALL_THEME_COLORS[theme];

    for (let z = 0; z < 32; z++) {
        for (let y = 3; y <= 34; y++) {
            const ht = (y - 3) / 31;
            const isAlcoveBox = z >= 11 && z <= 20 && y >= 10 && y <= 22;
            const alcoveArch = isAlcoveBox && (y <= 19 || (Math.abs(z - 15.5) <= 4.5 - (y - 19) * 1.1));

            if (alcoveArch) {
                const isBot = y <= 12;
                const isTop = y >= 18;
                const backHex = isBot
                    ? wc.alcoveBot
                    : y <= 17
                        ? wc.alcoveMid
                        : wc.alcoveTop;
                const backEmissive = (isBot && wc.alcoveBotEmissive) || (isTop && wc.alcoveTopEmissive);
                g.set(2, y, z, backHex, backEmissive);
                // Refined lattice grille (vertical bars + horizontal transom)
                const vBar = z === 13 || z === 16 || z === 18;
                const hBar = (y === 14 || (theme === 'yellow' && y === 17)) && z >= 12 && z <= 19;
                if ((vBar && y >= 11 && y <= 19) || hBar) {
                    g.set(1, y, z, hBar ? wc.grilleH : wc.grilleV);
                }
                continue;
            }

            // Sculpted stone molding frame & sill around alcove
            const isAlcoveSill = y === 9 && z >= 10 && z <= 21;
            const isAlcoveJamb = (z === 10 || z === 21) && y >= 10 && y <= 20;
            const isAlcoveArchTrim = !alcoveArch && y >= 19 && y <= 23 && z >= 10 && z <= 21
                && Math.abs(z - 15.5) <= 5.6 - (y - 19) * 1.05;
            if (isAlcoveSill || isAlcoveJamb || isAlcoveArchTrim) {
                g.set(1, y, z, wc.frameBack);
                g.set(0, y, z, isAlcoveSill ? wc.frameSill : wc.frameJamb);
                continue;
            }

            // Stone wainscoting dado rail (y = 7..8) separating foundation from upper wall
            if (y === 7 || y === 8) {
                g.set(1, y, z, wc.dadoBack);
                g.set(0, y, z, y === 8 ? wc.dadoTop : wc.dadoBot);
                continue;
            }

            // Lower foundation courses (y = 3..6)
            if (y <= 6) {
                const blockIdx = Math.floor(z / 4);
                const joint = z % 4 === 0 || y === 3;
                g.set(1, y, z, joint ? wc.foundJoint : stoneTone(blockIdx, y, 4, true, ht, theme));
                if (!joint && y >= 4 && hashInt(blockIdx, y, 13) > 0.62) {
                    g.set(0, y, z, stoneTone(blockIdx, y, 5, true, ht, theme));
                }
                continue;
            }

            // Upper cornice molding leading into ceiling haunch (y = 31..32)
            if (y === 31 || y === 32) {
                g.set(1, y, z, wc.corniceBack);
                if (y === 31 || z % 2 === 0) g.set(0, y, z, wc.corniceFace);
                continue;
            }

            const course = Math.floor(y / 4);
            const stagger = course % 2 === 1 ? 3 : 0;
            const brickIdx = Math.floor((z + stagger) / 6);
            const brickU = (z + stagger) % 6;
            const brickV = y % 4;
            const isMortar = brickU === 0 || brickV === 0;
            const protrude = !isMortar && hashInt(course, brickIdx, 7) > 0.56;

            g.set(1, y, z, isMortar ? wc.mortar : stoneTone(brickIdx, course, 1, false, ht, theme));
            if (protrude) {
                g.set(0, y, z, stoneTone(brickIdx, course, 0, false, ht, theme));
            }
        }

        // Main horizontal conduit pipe (y = 24..25) with riveted bracket clamps
        const clamp = z % 8 === 0;
        g.set(0, 24, z, clamp ? wc.pipeBotClamp : wc.pipeBot);
        g.set(0, 25, z, clamp ? wc.pipeTopClamp : wc.pipeTop, theme === 'red' && clamp);
        if (clamp) {
            g.set(-1, 24, z, wc.clampOutBot);
            g.set(-1, 25, z, wc.clampOutTop);
        }

        // Companion thin pressure / trim line (y = 27)
        const warmClamp = (z + 4) % 8 === 0;
        g.set(0, 27, z, warmClamp ? wc.pipe2Clamp : wc.pipe2);

        // Theme base accent along foundation (blue: damp moss, red: glowing magma cracks, yellow: sand mounds)
        const accentSeed = hashInt(z, 5, 99);
        if (accentSeed > 0.64) {
            g.set(0, 3, z, wc.baseAccentA, wc.baseAccentEmissive);
            if (accentSeed > 0.72) g.set(0, 4, z, wc.baseAccentB, wc.baseAccentEmissive);
            if (accentSeed > 0.84) g.set(0, 5, z, wc.baseAccentC, wc.baseAccentEmissive);
        }
    }

    // Stepped vaulted ceiling haunch & overhead ribs (x = -16..0, y = 32..36)
    for (let z = 0; z < 32; z++) {
        const isRib = z % 8 === 0;
        const zBand = Math.floor(z / 8);
        for (let dx = 0; dx <= 16; dx++) {
            const yBase = dx < 3 ? 32 : dx < 7 ? 33 : dx < 12 ? 34 : 35;
            const yFloor = isRib ? Math.max(31, yBase - 1) : yBase;
            const xBand = Math.floor(dx / 5);
            for (let y = yFloor; y <= 36; y++) {
                g.set(-dx, y, z, isRib ? wc.ceilRib : stoneTone(xBand, zBand, 3, true, 0.25, theme));
            }
        }
        // Overhead hanging conduit pipe at dx = 14
        g.set(-14, 33, z, z % 8 === 0 ? wc.ceilPipeClamp : wc.ceilPipe);
    }

    return g.build(VX, VY, VZ, 0, 0, 0, false, 6);
}

const PLATFORM_THEME_COLORS: Record<TunnelThemeId, {
    stripeLow: string;
    stripeDarkLow: string;
    stripeEdge: string;
    stripeMid: string;
    stripeDarkTop: string;
    stripeInnerHi: string;
    stripeInnerLo: string;
    stripeDarkIn: string;
    curbUnderA: string;
    curbUnderB: string;
    tactileGroove: string;
    tactileFace: string;
    tactileUnderA: string;
    tactileUnderB: string;
    wallDrain: string;
    wallCoping: string;
    wallUnder: string;
    deckJoint: string;
    bracketTop: string;
    bracketBot: string;
    bracketTip: string;
    kickBot: string;
    kickPipe: string;
    kickWall: string;
}> = {
    blue: {
        stripeLow: '#a37e3c',
        stripeDarkLow: '#1e3443',
        stripeEdge: '#cfa858',
        stripeMid: '#e2bf6e',
        stripeDarkTop: '#2b475a',
        stripeInnerHi: '#d6b262',
        stripeInnerLo: '#bd964c',
        stripeDarkIn: '#243d4e',
        curbUnderA: '#1b303f',
        curbUnderB: '#172a38',
        tactileGroove: '#223a4b',
        tactileFace: '#315469',
        tactileUnderA: '#1a2f3d',
        tactileUnderB: '#162835',
        wallDrain: '#1c3343',
        wallCoping: '#28475b',
        wallUnder: '#192d3b',
        deckJoint: '#1c3242',
        bracketTop: '#385e75',
        bracketBot: '#29485c',
        bracketTip: '#32556b',
        kickBot: '#11212e',
        kickPipe: '#294b60',
        kickWall: '#182c3b',
    },
    red: {
        stripeLow: '#a82c1e',
        stripeDarkLow: '#241216',
        stripeEdge: '#e04832',
        stripeMid: '#ff6c42',
        stripeDarkTop: '#381b21',
        stripeInnerHi: '#f05a36',
        stripeInnerLo: '#c43e26',
        stripeDarkIn: '#2e161b',
        curbUnderA: '#241115',
        curbUnderB: '#1c0d10',
        tactileGroove: '#2b151a',
        tactileFace: '#4d262d',
        tactileUnderA: '#221014',
        tactileUnderB: '#1a0c0f',
        wallDrain: '#261216',
        wallCoping: '#422026',
        wallUnder: '#1f0e12',
        deckJoint: '#241115',
        bracketTop: '#5c2d34',
        bracketBot: '#422026',
        bracketTip: '#4f272d',
        kickBot: '#14090b',
        kickPipe: '#7a2b22',
        kickWall: '#241115',
    },
    yellow: {
        stripeLow: '#bd8d2c',
        stripeDarkLow: '#332614',
        stripeEdge: '#ebbd47',
        stripeMid: '#ffe073',
        stripeDarkTop: '#47361c',
        stripeInnerHi: '#f2ca5a',
        stripeInnerLo: '#d4a43b',
        stripeDarkIn: '#3b2c17',
        curbUnderA: '#362714',
        curbUnderB: '#2b1f10',
        tactileGroove: '#423018',
        tactileFace: '#7a5d30',
        tactileUnderA: '#332513',
        tactileUnderB: '#291d0e',
        wallDrain: '#3d2d16',
        wallCoping: '#6e532b',
        wallUnder: '#332513',
        deckJoint: '#3b2b15',
        bracketTop: '#876736',
        bracketBot: '#664d27',
        bracketTip: '#7a5d30',
        kickBot: '#24190c',
        kickPipe: '#a67b30',
        kickWall: '#362714',
    },
};

/**
 * Fine 3D voxel subway platform edge segment (+X side; rotate Y=180 for -X).
 * Length = ROW_Z (2.35m), Z = 0..39, grounded at y = 0..0.54m (sits at y = 0.06 -> 0.60m).
 */
export function buildPlatformSegGeometry(theme: TunnelThemeId = 'blue'): VoxelGeometryData {
    const g = new VoxelGrid();
    const V = 2.35 / 40;
    const VY = 0.06;
    const pc = PLATFORM_THEME_COLORS[theme];

    for (let z = 0; z < 40; z++) {
        const stripe = Math.floor(z / 8) % 2 === 0;
        const stripeEdge = z % 8 === 0 || z % 8 === 7;
        // Overhanging 2-step chamfered curb slab (y = 6..8)
        for (let x = 0; x <= 33; x++) {
            if (x === 0) {
                g.set(x, 7, z, stripe ? pc.stripeLow : pc.stripeDarkLow);
                g.set(x, 8, z, stripe ? (stripeEdge ? pc.stripeEdge : pc.stripeMid) : pc.stripeDarkTop);
                continue;
            }
            if (x <= 2) {
                g.set(x, 8, z, stripe ? (x === 2 ? pc.stripeInnerLo : pc.stripeInnerHi) : pc.stripeDarkIn);
                g.set(x, 7, z, pc.curbUnderA);
                if (x >= 1) g.set(x, 6, z, pc.curbUnderB);
            } else if (x === 3 || x === 4) {
                // Fine tactile coping strip separating curb from stone deck
                const groove = x === 3 && z % 2 === 0;
                g.set(x, 8, z, groove ? pc.tactileGroove : pc.tactileFace);
                g.set(x, 7, z, pc.tactileUnderA);
                g.set(x, 6, z, pc.tactileUnderB);
            } else if (x >= 29) {
                // Wall-side cable trunking & drainage coping
                g.set(x, 8, z, x === 29 ? pc.wallDrain : pc.wallCoping);
                g.set(x, 7, z, pc.wallUnder);
            } else {
                const joint = z % 10 === 0 || x % 10 === 0;
                const tileX = Math.floor(x / 10);
                const tileZ = Math.floor(z / 10);
                g.set(x, 8, z, joint ? pc.deckJoint : stoneTone(tileX, 4, tileZ, false, 0.55, theme));
                g.set(x, 7, z, pc.curbUnderA);
            }
        }

        // Recessed supporting wall, slender brackets & recessed conduit pipe under overhang (y = 0..5)
        const bracket = z % 20 === 9 || z % 20 === 10;
        for (let y = 0; y <= 5; y++) {
            if (bracket) {
                g.set(2, y, z, y >= 4 ? pc.bracketTop : pc.bracketBot);
                if (y >= 4) g.set(1, y, z, pc.bracketTip);
            }
            const isPipe = y === 3 && !bracket;
            g.set(3, y, z, y === 0 ? pc.kickBot : isPipe ? pc.kickPipe : pc.kickWall);
        }
    }

    return g.build(V, VY, V, 0, -0.5, 0, false, 10);
}

const ROAD_THEME_COLORS: Record<TunnelThemeId, {
    bedCenter: string;
    bedSide: string;
    gutterSeam: string;
    gutterBody: string;
    railBase: string;
    railTick: string;
    railBody: string;
    beaconCore: string;
    beaconOuter: string;
    beaconOff: string;
    rimNear: string;
    rimFar: string;
    centerTiles: readonly [string, string, string, string];
    sideTiles: readonly [string, string, string, string];
}> = {
    blue: {
        bedCenter: '#1c3445',
        bedSide: '#172c3a',
        gutterSeam: '#1e3647',
        gutterBody: '#28475a',
        railBase: '#244153',
        railTick: '#88eceb',
        railBody: '#4a8ca6',
        beaconCore: '#bdfef9',
        beaconOuter: '#4fd1cc',
        beaconOff: '#203c4e',
        rimNear: '#326073',
        rimFar: '#2a4d62',
        centerTiles: ['#3d6982', '#365f77', '#30556b', '#2b4d62'],
        sideTiles: ['#31566c', '#2b4d61', '#254457', '#213d4f'],
    },
    red: {
        bedCenter: '#291317',
        bedSide: '#210f13',
        gutterSeam: '#2e151a',
        gutterBody: '#401e24',
        railBase: '#381a20',
        railTick: '#ff9654',
        railBody: '#8a3e3a',
        beaconCore: '#ffe0a3',
        beaconOuter: '#ff5c2e',
        beaconOff: '#36191f',
        rimNear: '#662b2b',
        rimFar: '#472127',
        centerTiles: ['#5c3037', '#522a30', '#48242a', '#3f1f24'],
        sideTiles: ['#472329', '#3f1e23', '#36191e', '#2e1519'],
    },
    yellow: {
        bedCenter: '#3d2d16',
        bedSide: '#332512',
        gutterSeam: '#453319',
        gutterBody: '#5c4523',
        railBase: '#543e1e',
        railTick: '#fff29e',
        railBody: '#ba8e3c',
        beaconCore: '#fff9cc',
        beaconOuter: '#ffbe38',
        beaconOff: '#4a371a',
        rimNear: '#8f6b30',
        rimFar: '#6e5226',
        centerTiles: ['#87683a', '#7a5d33', '#6e532c', '#634a27'],
        sideTiles: ['#6b512c', '#614927', '#543f21', '#4a371c'],
    },
};

/**
 * Fine 3D voxel 3-lane subway track segment (108 x 40 voxels: VX = 0.0597m, VZ = 0.05875m).
 * Compact greedy-meshed face count (<700 faces) across all themes.
 */
export function buildRoadSegGeometry(theme: TunnelThemeId = 'blue'): VoxelGeometryData {
    const g = new VoxelGrid();
    const VX = 6.45 / 108;
    const VZ = 2.35 / 40;
    const VY = 0.045;
    const rc = ROAD_THEME_COLORS[theme];

    for (let x = -54; x < 54; x++) {
        const absX = Math.abs(x + 0.5);
        const isOuterGutter = absX >= 51.5;
        const isLaneDivider = Math.abs(absX - 18) <= 0.6;
        const isBeaconRim = absX >= 1.2 && absX <= 2.2;
        const inCenterLane = absX < 18;

        for (let z = 0; z < 40; z++) {
            // Base bed voxel (softer tone so narrow hairline joints never strobe black)
            g.set(x, 0, z, inCenterLane ? rc.bedCenter : rc.bedSide);

            // Outer recessed 6cm drainage slot & curb shoulder
            if (isOuterGutter) {
                if (absX < 52.6) g.set(x, 1, z, z % 10 === 0 ? rc.gutterSeam : rc.gutterBody);
                continue;
            }

            // Sleek 6cm lane-divider rail with glowing guide ticks
            if (isLaneDivider) {
                g.set(x, 1, z, rc.railBase);
                const tick = (z >= 8 && z <= 9) || (z >= 28 && z <= 29);
                g.set(x, 2, z, tick ? rc.railTick : rc.railBody, tick);
                continue;
            }

            // Sleek 12cm center-lane glowing guide strip
            if (inCenterLane && (x === -1 || x === 0)) {
                const beacon = (z >= 5 && z <= 13) || (z >= 25 && z <= 33);
                if (beacon) {
                    const isCore = (z >= 7 && z <= 11) || (z >= 27 && z <= 31);
                    g.set(x, 1, z, isCore ? rc.beaconCore : rc.beaconOuter, true);
                    continue;
                }
                g.set(x, 1, z, rc.beaconOff);
                continue;
            }

            // Fine 6cm beveled housing flanking the center guide strip
            if (isBeaconRim) {
                const nearBeacon = (z >= 5 && z <= 13) || (z >= 25 && z <= 33);
                if (z % 10 === 0) continue;
                g.set(x, 1, z, nearBeacon ? rc.rimNear : rc.rimFar);
                continue;
            }

            // Narrow 5.9cm cross-slab expansion seam every 10 voxels along Z
            if (z % 10 === 0) continue;

            const tileX = Math.floor((x + 54) / 6);
            const tileZ = Math.floor(z / 10);
            const h = hashInt(tileX, tileZ, inCenterLane ? 1 : 2);
            const tiles = inCenterLane ? rc.centerTiles : rc.sideTiles;
            const hex = h > 0.72 ? tiles[0] : h > 0.42 ? tiles[1] : h > 0.18 ? tiles[2] : tiles[3];
            g.set(x, 1, z, hex);
        }
    }

    return g.build(VX, VY, VZ, -0.5, 0, 0);
}

/**
 * Fine 23x23x23 voxel arcane supply crate (V = 0.0543m) with 2-step chamfered corners,
 * recessed beveled wood planks, crisp gold rivets, and faceted glowing crystal emblem.
 */
export function buildCrateGeometry(tier: 0 | 1 | 2): VoxelGeometryData {
    const g = new VoxelGrid();
    const tierPalette: Record<0 | 1 | 2, { main: string; glow: string; dark: string }> = {
        0: { main: '#5ec2ff', glow: '#c9f0ff', dark: '#276594' },
        1: { main: '#ffe566', glow: '#fff8c4', dark: '#ad821f' },
        2: { main: '#ff9642', glow: '#ffd7ad', dark: '#9e4614' },
    };
    const tc = tierPalette[tier];
    const R = 11;
    const H = 22;

    for (let x = -R; x <= R; x++) {
        for (let y = 0; y <= H; y++) {
            for (let z = -R; z <= R; z++) {
                const ax = Math.abs(x);
                const az = Math.abs(z);
                const ay = Math.min(y, H - y);
                // Smooth 2-step chamfer on all 12 outer edges and 8 corners
                const edgeCount = (ax === R ? 1 : 0) + (az === R ? 1 : 0) + (ay === 0 ? 1 : 0);
                if (edgeCount >= 2) continue;
                if (ax >= R - 1 && az >= R - 1 && ay <= 1) continue;

                const onOuter = ax === R || az === R || ay === 0;
                const isBand = y === 10 || y === 11 || y === 12;
                // Recess inner plank faces by 1 voxel for crisp 3D frame depth
                const inPanelX = ax === R && az <= 7 && y >= 4 && y <= H - 4 && !isBand;
                const inPanelZ = az === R && ax <= 7 && y >= 4 && y <= H - 4 && !isBand;
                const inPanelY = y === H && ax <= 7 && az <= 7;
                if (inPanelX || inPanelZ || inPanelY) continue;

                const isCorner = (ax >= 8 && az >= 8) || (ax >= 8 && ay <= 3) || (az >= 8 && ay <= 3);
                const isRivet = ((ax === 8 && az === 10) || (az === 8 && ax === 10)) && (ay === 2 || ay === 3);

                if (isRivet) {
                    g.set(x, y, z, '#ffeb8f');
                } else if (isBand) {
                    const isCenterBand = y === 11;
                    g.set(x, y, z, onOuter ? (isCenterBand ? tc.glow : tc.main) : tc.dark, onOuter && isCenterBand);
                } else if (isCorner) {
                    g.set(x, y, z, (ax + az + y) % 5 === 0 ? '#2f2347' : '#231936');
                } else {
                    const plankSeam = (ax === R - 1 && az % 4 === 0) || (az === R - 1 && ax % 4 === 0);
                    g.set(x, y, z, plankSeam ? '#382559' : hashInt(x, Math.floor(y / 2), z) > 0.5 ? '#583e87' : '#4a3373');
                }
            }
        }
    }

    // Faceted glowing diamond crystal emblems on 4 sides + top
    for (const [dx, dy, dz] of [[0, 11, -R], [0, 11, R], [-R, 11, 0], [R, 11, 0], [0, H, 0]] as const) {
        g.set(dx, dy, dz, tc.glow, true);
        if (dx === 0 && dy === 11) {
            for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-2, 0], [2, 0], [0, -2], [0, 2]] as const) {
                g.set(ox, 11 + oy, dz, Math.abs(ox) + Math.abs(oy) <= 1 ? tc.glow : tc.main, true);
            }
        }
    }

    const V = 1.25 / (R * 2 + 1);
    return g.build(V, V, V, 0, 0, 0);
}

/**
 * Hero-scale (V = 0.044m) 3D branching coral cluster in a brass-studded chamfered stone planter,
 * sculpted with a smooth 5-step color gradient from deep root to translucent glowing tips.
 */
export function buildCoralGeometry(rose: boolean): VoxelGeometryData {
    const g = new VoxelGrid();
    const ramp = rose
        ? ['#752d4f', '#9e3f69', '#c95c89', '#eb88b0', '#ffc7de']
        : ['#195254', '#247271', '#389d97', '#5ecbc0', '#acf7ee'];

    // Sculpted chamfered octagonal stone planter (x,z in [-7..7], y = 0..4)
    for (let x = -7; x <= 7; x++) {
        for (let z = -7; z <= 7; z++) {
            const d = Math.abs(x) + Math.abs(z);
            if (d > 10) continue;
            g.set(x, 0, z, '#162936');
            g.set(x, 1, z, '#1b3140');
            const isRim = d >= 8 || Math.abs(x) === 7 || Math.abs(z) === 7;
            if (isRim) {
                const isStud = (Math.abs(x) === 7 && Math.abs(z) === 2) || (Math.abs(z) === 7 && Math.abs(x) === 2);
                g.set(x, 2, z, isStud ? '#c49b50' : '#2a4a5e');
                g.set(x, 3, z, isStud ? '#dfc076' : '#33586f');
                if ((x + z) % 2 === 0 && d <= 9) g.set(x, 4, z, '#416c85');
            } else {
                const pebble = hashInt(x, 2, z) > 0.68;
                g.set(x, 2, z, pebble ? '#254c54' : '#132633');
            }
        }
    }

    // Smoothly curved fine-voxel coral branches (y = 3..18, ~0.82m tall)
    const branches: Array<Array<readonly [number, number, number]>> = [
        [[0, 3, 0], [0, 4, 0], [0, 5, 0], [0, 6, 0], [-1, 7, 0], [-1, 8, 1], [-1, 9, 1], [-2, 10, 1], [-2, 11, 1], [-3, 12, 2], [-3, 13, 2], [-3, 14, 2], [-4, 15, 2], [-4, 16, 2]],
        [[0, 4, 0], [1, 5, 0], [1, 6, 0], [2, 7, -1], [2, 8, -1], [3, 9, -1], [3, 10, -2], [4, 11, -2], [4, 12, -2], [5, 13, -2], [5, 14, -2]],
        [[0, 3, 0], [-1, 4, -1], [-1, 5, -1], [-2, 6, -1], [-3, 7, -2], [-3, 8, -2], [-4, 9, -2], [-4, 10, -3], [-5, 11, -3], [-5, 12, -3], [-5, 13, -3]],
        [[0, 5, 0], [0, 6, 1], [1, 7, 2], [1, 8, 2], [2, 9, 3], [2, 10, 3], [2, 11, 4], [2, 12, 4], [3, 13, 4]],
        [[1, 7, 0], [1, 8, 0], [0, 9, 0], [0, 10, 0], [0, 11, -1], [0, 12, -1], [-1, 13, -1], [-1, 14, -1], [-1, 15, -1], [-1, 16, -1], [-1, 17, -1]],
        [[-1, 7, -1], [-2, 8, 1], [-2, 9, 2], [-3, 10, 2], [-3, 11, 3], [-3, 12, 3], [-4, 13, 3]],
        [[2, 8, -1], [2, 9, 0], [3, 10, 1], [3, 11, 1], [4, 12, 1], [4, 13, 1]],
    ];
    for (const arm of branches) {
        const len = arm.length;
        for (let i = 0; i < len; i++) {
            const [bx, by, bz] = arm[i];
            const ratio = i / Math.max(1, len - 1);
            const idx = Math.min(4, Math.floor(ratio * 4.99));
            const isTip = idx >= 4;
            const hex = ramp[idx];
            g.set(bx, by, bz, hex, isTip);
            // Tapered fuller lower trunk (first 30% of each main branch)
            if (i <= 2) {
                g.set(bx + 1, by, bz, ramp[Math.max(0, idx - 1)]);
                g.set(bx, by, bz - 1, ramp[Math.max(0, idx - 1)]);
            }
            if (isTip && i === len - 1) {
                g.set(bx + (bx >= 0 ? 1 : -1), by, bz, ramp[3], false);
                g.set(bx, by + 1, bz, ramp[4], true);
            }
        }
    }

    const V = 0.044;
    return g.build(V, V, V, 0, 0, 0);
}

/**
 * Hero-scale (V = 0.044m) themed platform landmark prop sitting in an octagonal pedestal/planter:
 * - blue: branching bioluminescent coral cluster (rose / jade)
 * - red: cast-iron volcanic magma planter with crimson magma crystal spires (false) or roaring forge brazier flame (true)
 * - yellow: carved sandstone & lapis-gold temple pedestal with solar amber crystal spires (false) or gilded solar flame urn (true)
 */
export function buildThemePropGeometry(theme: TunnelThemeId, variantB: boolean): VoxelGeometryData {
    if (theme === 'blue') return buildCoralGeometry(variantB);

    const g = new VoxelGrid();
    const V = 0.044;

    if (theme === 'red') {
        // Heavy riveted cast-iron & obsidian octagonal forge brazier base (y = 0..4)
        for (let x = -7; x <= 7; x++) {
            for (let z = -7; z <= 7; z++) {
                const d = Math.abs(x) + Math.abs(z);
                if (d > 10) continue;
                g.set(x, 0, z, '#170a0d');
                g.set(x, 1, z, '#241014');
                const isRim = d >= 8 || Math.abs(x) === 7 || Math.abs(z) === 7;
                if (isRim) {
                    const isStud = (Math.abs(x) === 7 && Math.abs(z) === 2) || (Math.abs(z) === 7 && Math.abs(x) === 2);
                    g.set(x, 2, z, isStud ? '#d96632' : '#381a20');
                    g.set(x, 3, z, isStud ? '#ff9957' : '#4d252c');
                    if ((x + z) % 2 === 0 && d <= 9) g.set(x, 4, z, '#5e2e36');
                } else {
                    const coal = hashInt(x, 2, z);
                    const hot = coal > 0.56;
                    g.set(x, 2, z, hot ? (coal > 0.78 ? '#ff7633' : '#b82c1a') : '#2b1014', hot);
                }
            }
        }

        if (!variantB) {
            // Crimson-lava faceted crystal spires erupting from the magma bed
            const ramp = ['#661216', '#a3221c', '#e04224', '#ff7e36', '#ffe691'];
            const spires: Array<{ ox: number; oz: number; dx: number; dz: number; h: number; r: number }> = [
                { ox: 0, oz: 0, dx: 0, dz: 0, h: 16, r: 2 },
                { ox: -2, oz: 1, dx: -0.24, dz: 0.14, h: 13, r: 1 },
                { ox: 2, oz: -1, dx: 0.25, dz: -0.14, h: 12, r: 1 },
                { ox: 1, oz: 2, dx: 0.16, dz: 0.24, h: 11, r: 1 },
                { ox: -1, oz: -2, dx: -0.18, dz: -0.22, h: 10, r: 1 },
            ];
            for (const s of spires) {
                for (let i = 0; i <= s.h; i++) {
                    const t = i / s.h;
                    const cx = Math.round(s.ox + s.dx * i);
                    const cz = Math.round(s.oz + s.dz * i);
                    const y = 3 + i;
                    const rad = t > 0.72 ? 0 : t > 0.35 ? Math.max(0, s.r - 1) : s.r;
                    const idx = Math.min(4, Math.floor(t * 4.99));
                    const emissive = idx >= 3;
                    for (let lx = -rad; lx <= rad; lx++) {
                        for (let lz = -rad; lz <= rad; lz++) {
                            if (rad >= 2 && Math.abs(lx) + Math.abs(lz) > 2) continue;
                            if (rad === 1 && Math.abs(lx) === 1 && Math.abs(lz) === 1) continue;
                            g.set(cx + lx, y, cz + lz, ramp[idx], emissive);
                        }
                    }
                }
            }
        } else {
            // Roaring sculpted volcanic flame plumes rising from glowing iron fire-bowl
            const ramp = ['#7a1816', '#c42e1b', '#f25b24', '#ff9e38', '#fff3b0'];
            for (let y = 3; y <= 17; y++) {
                const t = (y - 3) / 14;
                const rad = Math.max(0, Math.round((1 - t * 0.85) * 4.2));
                const swayX = Math.round(Math.sin(t * 4.2) * 1.1);
                const swayZ = Math.round(Math.cos(t * 3.6) * 0.8);
                for (let dx = -rad; dx <= rad; dx++) {
                    for (let dz = -rad; dz <= rad; dz++) {
                        const dist = Math.hypot(dx, dz);
                        if (dist > rad + 0.35) continue;
                        const coreBoost = Math.max(0, 1 - dist / Math.max(1, rad + 0.5)) * 0.38;
                        const heat = clamp01(t * 0.65 + coreBoost + (hashInt(dx + 7, y, dz + 7) - 0.5) * 0.14);
                        const idx = Math.min(4, Math.floor(heat * 4.99));
                        g.set(dx + swayX, y, dz + swayZ, ramp[idx], idx >= 2);
                    }
                }
            }
            // Sculpted side flame tongues licking upward
            for (const [bx, bz, bh] of [[-3, 1, 10], [3, -1, 11], [1, 3, 9], [-1, -3, 9]] as const) {
                for (let y = 4; y <= bh; y++) {
                    const lt = (y - 4) / Math.max(1, bh - 4);
                    const idx = Math.min(4, Math.floor((0.35 + lt * 0.65) * 4.99));
                    g.set(bx, y, bz, ramp[idx], idx >= 2);
                }
            }
        }
        return g.build(V, V, V, 0, 0, 0);
    }

    // Yellow theme: carved sandstone & lapis-gold octagonal temple pedestal (y = 0..4)
    for (let x = -7; x <= 7; x++) {
        for (let z = -7; z <= 7; z++) {
            const d = Math.abs(x) + Math.abs(z);
            if (d > 10) continue;
            g.set(x, 0, z, '#362714');
            g.set(x, 1, z, '#4d381c');
            const isRim = d >= 8 || Math.abs(x) === 7 || Math.abs(z) === 7;
            if (isRim) {
                const isStud = (Math.abs(x) === 7 && Math.abs(z) === 2) || (Math.abs(z) === 7 && Math.abs(x) === 2);
                const isLapis = !isStud && (Math.abs(x) === 7 || Math.abs(z) === 7) && (x + z) % 3 === 0;
                g.set(x, 2, z, isStud ? '#e6b840' : isLapis ? '#2b5578' : '#70542a');
                g.set(x, 3, z, isStud ? '#ffe27a' : '#8f6c36');
                if ((x + z) % 2 === 0 && d <= 9) g.set(x, 4, z, '#cfa244');
            } else {
                const sand = hashInt(x, 2, z);
                g.set(x, 2, z, sand > 0.65 ? '#d9b566' : '#9c7838');
            }
        }
    }

    if (!variantB) {
        // Regal hexagonal solar-amber crystal obelisk cluster
        const ramp = ['#8c5812', '#c4821c', '#ebb12e', '#ffda5e', '#fff9c4'];
        const spires: Array<{ ox: number; oz: number; dx: number; dz: number; h: number; r: number }> = [
            { ox: 0, oz: 0, dx: 0, dz: 0, h: 16, r: 2 },
            { ox: -3, oz: 0, dx: -0.12, dz: 0.08, h: 11, r: 1 },
            { ox: 3, oz: 0, dx: 0.12, dz: -0.08, h: 11, r: 1 },
            { ox: 0, oz: 3, dx: 0.06, dz: 0.12, h: 10, r: 1 },
            { ox: 0, oz: -3, dx: -0.06, dz: -0.12, h: 10, r: 1 },
        ];
        for (const s of spires) {
            for (let i = 0; i <= s.h; i++) {
                const t = i / s.h;
                const cx = Math.round(s.ox + s.dx * i);
                const cz = Math.round(s.oz + s.dz * i);
                const y = 3 + i;
                const rad = t > 0.78 ? 0 : t > 0.42 ? Math.max(0, s.r - 1) : s.r;
                const idx = Math.min(4, Math.floor(t * 4.99));
                const emissive = idx >= 3;
                for (let lx = -rad; lx <= rad; lx++) {
                    for (let lz = -rad; lz <= rad; lz++) {
                        if (rad >= 2 && Math.abs(lx) + Math.abs(lz) > 2) continue;
                        if (rad === 1 && Math.abs(lx) === 1 && Math.abs(lz) === 1) continue;
                        g.set(cx + lx, y, cz + lz, ramp[idx], emissive);
                    }
                }
            }
        }
        // Subtle lapis-lazuli collar ring at the foot of the central amber obelisk
        for (const [lx, lz] of [[-2, 0], [2, 0], [0, -2], [0, 2]] as const) {
            g.set(lx, 4, lz, '#2f6587');
        }
    } else {
        // Gilded temple lotus chalice crowned with a radiant solar flame
        for (let y = 3; y <= 7; y++) {
            const rad = y === 3 ? 2 : y <= 5 ? 3 : 4;
            for (let dx = -rad; dx <= rad; dx++) {
                for (let dz = -rad; dz <= rad; dz++) {
                    const d = Math.abs(dx) + Math.abs(dz);
                    if (d > rad + 1) continue;
                    const isRim = y === 7 && d >= rad;
                    if (y === 7 && !isRim) continue;
                    const isLapis = y === 5 && (Math.abs(dx) === 3 || Math.abs(dz) === 3) && (dx === 0 || dz === 0);
                    g.set(dx, y, dz, isLapis ? '#2f6587' : isRim ? '#ffe27a' : y >= 6 ? '#d9aa3e' : '#a67b29');
                }
            }
        }
        const flameRamp = ['#996012', '#d48d1e', '#f5bd31', '#ffe26e', '#ffffdb'];
        for (let y = 7; y <= 18; y++) {
            const t = (y - 7) / 11;
            const rad = Math.max(0, Math.round((1 - t * 0.88) * 3.3));
            for (let dx = -rad; dx <= rad; dx++) {
                for (let dz = -rad; dz <= rad; dz++) {
                    const dist = Math.hypot(dx, dz);
                    if (dist > rad + 0.3) continue;
                    const core = Math.max(0, 1 - dist / Math.max(1, rad + 0.5)) * 0.42;
                    const heat = clamp01(t * 0.62 + core);
                    const idx = Math.min(4, Math.floor(heat * 4.99));
                    g.set(dx, y, dz, flameRamp[idx], idx >= 2);
                }
            }
        }
    }

    return g.build(V, V, V, 0, 0, 0);
}

/**
 * 3D tapered voxel comet bolt (white-tinted so mainColor tints per weapon tier).
 */
export function buildShotGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();
    // Nose (+Z toward target) to tail (-Z)
    for (let z = -5; z <= 4; z++) {
        const rad = z >= 3 ? 0 : z >= 0 ? 1 : z >= -2 ? 1 : 0;
        for (let x = -rad; x <= rad; x++) {
            for (let y = -rad; y <= rad; y++) {
                if (rad === 1 && Math.abs(x) === 1 && Math.abs(y) === 1) continue; // chamfered diamond cross-section
                const core = x === 0 && y === 0 && z >= -1;
                g.set(x, y, z, core ? '#ffffff' : '#cceeff', true);
            }
        }
    }
    const V = 0.055;
    return g.build(V, V, V, 0, 0, 0);
}

const EXIT_PORTAL_THEME: Record<TunnelThemeId, {
    trimHi: string;
    trimMid: string;
    curtain: readonly [string, string, string, string, string];
}> = {
    blue: {
        trimHi: '#f2d482',
        trimMid: '#cfa44e',
        curtain: ['#e2fffc', '#a3f8f0', '#56dcd5', '#30a6a8', '#1f6f78'],
    },
    red: {
        trimHi: '#ffba6b',
        trimMid: '#d9562e',
        curtain: ['#fff2ba', '#ffa347', '#f05426', '#b8291c', '#751614'],
    },
    yellow: {
        trimHi: '#fff3a6',
        trimMid: '#e6b83e',
        curtain: ['#fffad1', '#ffe06e', '#edb230', '#bd811c', '#7d5212'],
    },
};

/**
 * Grand 3D voxel station exit archway with stepped arch curve & smooth multi-tone themed portal core.
 */
export function buildExitGateGeometry(theme: TunnelThemeId = 'blue'): VoxelGeometryData {
    const g = new VoxelGrid();
    const V = 0.105;
    const ep = EXIT_PORTAL_THEME[theme];

    for (let x = -24; x <= 24; x++) {
        const ax = Math.abs(x);
        const archInnerY = ax >= 16 ? 0 : Math.round(24 + Math.sqrt(Math.max(0, 1 - (ax / 16) ** 2)) * 11);
        const archOuterY = 40;

        for (let y = 0; y <= archOuterY; y++) {
            const isFrame = ax >= 16 || y >= archInnerY;
            if (isFrame) {
                const depth = ax >= 18 && ax <= 22 ? 3 : 2;
                const ht = y / archOuterY;
                for (let z = -depth; z <= depth; z++) {
                    if (y === archOuterY && Math.abs(z) === 3) continue;
                    const trim = ax === 16 || y === archInnerY || (ax <= 3 && y <= archInnerY + 3);
                    g.set(
                        x,
                        y,
                        z,
                        trim ? (ax <= 2 ? ep.trimHi : ep.trimMid) : stoneTone(Math.floor(x / 2), Math.floor(y / 2), z, y <= 4, ht, theme),
                    );
                }
            } else {
                // Smooth 5-band glowing portal curtain inside the archway
                const dist = Math.hypot(x / 15.5, (y - 16.5) / 19.5);
                const hex = dist < 0.30
                    ? ep.curtain[0]
                    : dist < 0.54
                        ? ep.curtain[1]
                        : dist < 0.76
                            ? ep.curtain[2]
                            : dist < 0.94
                                ? ep.curtain[3]
                                : ep.curtain[4];
                g.set(x, y, 0, hex, dist < 0.85);
            }
        }
    }
    return applyWorldTriplanarUvs(g.build(V, V, V, 0, 0, 0), 2.35);
}

/**
 * Assign seamless world-space box-projected (triplanar) UVs so a single fine procedural
 * detail texture tiles at uniform physical pixel pitch (e.g. 2.35m / 128px = 1.84cm)
 * across every road, platform, wall, and arch face with zero seams across chunks or bays.
 */
export function applyWorldTriplanarUvs(geo: VoxelGeometryData, tileMeters = 2.35): VoxelGeometryData {
    const invTile = 1 / Math.max(1e-4, tileMeters);
    const pos = geo.positions;
    const nrm = geo.normals;
    const uvs = geo.uvs;
    const vertCount = pos.length / 3;
    for (let i = 0; i < vertCount; i++) {
        const i3 = i * 3;
        const i2 = i * 2;
        const px = pos[i3];
        const py = pos[i3 + 1];
        const pz = pos[i3 + 2];
        const anx = Math.abs(nrm[i3]);
        const any = Math.abs(nrm[i3 + 1]);
        const anz = Math.abs(nrm[i3 + 2]);
        if (any >= anx && any >= anz) {
            uvs[i2] = px * invTile;
            uvs[i2 + 1] = pz * invTile;
        } else if (anx >= anz) {
            uvs[i2] = pz * invTile;
            uvs[i2 + 1] = py * invTile;
        } else {
            uvs[i2] = px * invTile;
            uvs[i2 + 1] = py * invTile;
        }
    }
    return geo;
}

export type TunnelBayLightOptions = {
    bayLen: number;
    coralZ: number;
    leftCoralRose: boolean;
    theme?: TunnelThemeId;
};

const BAY_LIGHT_PROFILES: Record<TunnelThemeId, {
    shadowShift: readonly [number, number, number];
    vaultCoolRetention: readonly [number, number, number];
    lanternAdd: readonly [number, number, number];
    lanternMul: readonly [number, number, number];
    propA: readonly [number, number, number];
    propB: readonly [number, number, number];
    roadSpill: readonly [number, number, number];
    roadShadowShift: readonly [number, number, number];
}> = {
    blue: {
        shadowShift: [-0.05, 0.010, 0.026],
        vaultCoolRetention: [0, 0, 0.28],
        lanternAdd: [0.28, 0.20, 0.07],
        lanternMul: [0.58, 0.44, 0.18],
        propA: [0.28, 0.90, 0.84], // jade coral
        propB: [0.96, 0.44, 0.66], // rose coral
        roadSpill: [0.92, 0.68, 0.26],
        roadShadowShift: [0, 0.008, 0.022],
    },
    red: {
        shadowShift: [0.022, -0.012, -0.014],
        vaultCoolRetention: [0.20, 0.04, 0.04],
        lanternAdd: [0.34, 0.14, 0.04],
        lanternMul: [0.66, 0.34, 0.12],
        propA: [0.98, 0.34, 0.16], // crimson magma crystal
        propB: [1.00, 0.56, 0.18], // roaring forge brazier
        roadSpill: [1.00, 0.42, 0.16],
        roadShadowShift: [0.020, 0.004, 0.004],
    },
    yellow: {
        shadowShift: [0.016, 0.010, -0.012],
        vaultCoolRetention: [0.18, 0.12, 0.02],
        lanternAdd: [0.32, 0.24, 0.07],
        lanternMul: [0.60, 0.48, 0.16],
        propA: [1.00, 0.78, 0.26], // solar amber crystal
        propB: [1.00, 0.88, 0.42], // solar flame urn
        roadSpill: [1.00, 0.80, 0.30],
        roadShadowShift: [0.016, 0.010, 0.002],
    },
};

/**
 * Zero-runtime-cost continuous vertex-color lighting bake + triplanar detail UVs for a merged static tunnel bay.
 * Evaluates seamless periodic lantern falloff (at z=0 and z=bayLen), platform prop bounce light,
 * vertical vault shading, and themed crevice harmonization on every vertex.
 */
export function bakeTunnelBayLighting(
    geo: VoxelGeometryData,
    opts: TunnelBayLightOptions,
): VoxelGeometryData {
    const { bayLen, coralZ, leftCoralRose, theme = 'blue' } = opts;
    const lp = BAY_LIGHT_PROFILES[theme];
    const pos = geo.positions;
    const nrm = geo.normals;
    const col = geo.colors;
    const vertCount = pos.length / 3;

    const lanterns: readonly (readonly [number, number, number])[] = [
        [4.20, 2.24, 0],
        [-4.20, 2.24, 0],
        [4.20, 2.24, bayLen],
        [-4.20, 2.24, bayLen],
    ];
    const leftRgb = leftCoralRose ? lp.propB : lp.propA;
    const rightRgb = leftCoralRose ? lp.propA : lp.propB;

    const lanternRadius = 4.1;
    const coralRadius = 2.65;

    for (let i = 0; i < vertCount; i++) {
        const i3 = i * 3;
        const i4 = i * 4;
        const px = pos[i3];
        const py = pos[i3 + 1];
        const pz = pos[i3 + 2];
        const nx = nrm[i3];
        const ny = nrm[i3 + 1];
        const nz = nrm[i3 + 2];

        let r = col[i4];
        let g = col[i4 + 1];
        let b = col[i4 + 2];

        // Preserve pure emissive highlights (lantern glass cores, crystal/coral/flame tips)
        const maxCh = Math.max(r, g, b);
        const emissiveMask = clamp01((maxCh - 0.68) / 0.18);
        const invEm = 1 - emissiveMask;

        // 1. Soft themed shadow harmonization in recessed AO cavities
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const shadowT = clamp01((0.28 - lum) / 0.24) * invEm;
        if (theme === 'blue') {
            r *= 1 + lp.shadowShift[0] * shadowT;
        } else {
            r += lp.shadowShift[0] * shadowT;
        }
        g += lp.shadowShift[1] * shadowT;
        b += lp.shadowShift[2] * shadowT;

        // 2. Smooth vertical height atmosphere (grounded base -> clear mid -> deep vault)
        const lowShade = py < 0.95 ? 0.86 + 0.14 * clamp01(py / 0.95) : 1.0;
        const highShade = py > 3.7 ? 1.0 - 0.22 * clamp01((py - 3.7) / 1.55) : 1.0;
        const vMul = 1 - (1 - lowShade * highShade) * invEm;
        r *= vMul + (1 - vMul) * lp.vaultCoolRetention[0];
        g *= vMul + (1 - vMul) * lp.vaultCoolRetention[1];
        b *= vMul + (1 - vMul) * lp.vaultCoolRetention[2];

        // 3. Seamless periodic lantern light falloff
        let warm = 0;
        for (let li = 0; li < lanterns.length; li++) {
            const l = lanterns[li];
            const dx = l[0] - px;
            const dy = l[1] - py;
            const dz = l[2] - pz;
            const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (dist >= lanternRadius) continue;
            const u = 1 - dist / lanternRadius;
            const att = u * u * (3 - 2 * u);
            const ndotl = dist > 1e-4 ? (nx * dx + ny * dy + nz * dz) / dist : 1;
            const wrap = clamp01(ndotl * 0.52 + 0.48);
            warm += att * wrap * 0.46;
        }
        if (warm > 0) {
            const wAmt = Math.min(0.68, warm) * (1 - emissiveMask * 0.82);
            r += wAmt * (lp.lanternAdd[0] + r * lp.lanternMul[0]);
            g += wAmt * (lp.lanternAdd[1] + g * lp.lanternMul[1]);
            b += wAmt * (lp.lanternAdd[2] + b * lp.lanternMul[2]);
        }

        // 4. Soft platform prop bounce light on nearby alcove/planter/wall
        for (let ci = 0; ci < 2; ci++) {
            const cx = ci === 0 ? 3.82 : -3.82;
            const cy = 1.05;
            const dx = cx - px;
            const dy = cy - py;
            const dz = coralZ - pz;
            const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (dist >= coralRadius) continue;
            const u = 1 - dist / coralRadius;
            const att = u * u * (3 - 2 * u);
            const ndotl = dist > 1e-4 ? (nx * dx + ny * dy + nz * dz) / dist : 1;
            const wrap = clamp01(ndotl * 0.45 + 0.55);
            const cAmt = att * wrap * (theme === 'blue' ? 0.20 : 0.24) * invEm;
            const rgb = ci === 0 ? leftRgb : rightRgb;
            r += cAmt * rgb[0];
            g += cAmt * rgb[1];
            b += cAmt * rgb[2];
        }

        col[i4] = clamp01(r);
        col[i4 + 1] = clamp01(g);
        col[i4 + 2] = clamp01(b);
    }

    return applyWorldTriplanarUvs(geo, 2.35);
}

/**
 * Zero-runtime-cost cross-track smooth illumination + seamless triplanar UVs for merged static road chunks.
 * Independent of Z so repeating 3-row chunks tile seamlessly with zero seam.
 */
export function bakeRoadChunkLighting(
    geo: VoxelGeometryData,
    theme: TunnelThemeId = 'blue',
): VoxelGeometryData {
    const lp = BAY_LIGHT_PROFILES[theme];
    const pos = geo.positions;
    const col = geo.colors;
    const vertCount = pos.length / 3;

    for (let i = 0; i < vertCount; i++) {
        const i3 = i * 3;
        const i4 = i * 4;
        const px = pos[i3];
        const py = pos[i3 + 1];

        let r = col[i4];
        let g = col[i4 + 1];
        let b = col[i4 + 2];

        const maxCh = Math.max(r, g, b);
        const emissiveMask = clamp01((maxCh - 0.68) / 0.18);
        const invEm = 1 - emissiveMask;

        // Smooth Gaussian center-track focus tapering gently toward outer platform edges
        const absX = Math.abs(px);
        const xNorm = absX / 4.9;
        const centerFocus = Math.exp(-xNorm * xNorm * 1.25);
        const trackMul = 1 - (1 - (0.86 + 0.17 * centerFocus)) * invEm;
        r *= trackMul + (1 - trackMul) * lp.vaultCoolRetention[0];
        g *= trackMul + (1 - trackMul) * lp.vaultCoolRetention[1];
        b *= trackMul + (1 - trackMul) * (theme === 'blue' ? 0.25 : lp.vaultCoolRetention[2]);

        // Subtle themed lantern spill across upper platform decks (|x| in 3.2..4.8, y > 0.40)
        if (absX > 3.15 && py > 0.40) {
            const pNorm = 1 - Math.abs(absX - 4.0) / 1.1;
            const pAtt = clamp01(pNorm);
            const spill = pAtt * pAtt * 0.11 * invEm;
            r += spill * lp.roadSpill[0];
            g += spill * lp.roadSpill[1];
            b += spill * lp.roadSpill[2];
        }

        // Ambient shadow tint in deep recesses & under-platform kickplates
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const shadowT = clamp01((0.24 - lum) / 0.22) * invEm;
        r += lp.roadShadowShift[0] * shadowT;
        g += lp.roadShadowShift[1] * shadowT;
        b += lp.roadShadowShift[2] * shadowT;

        col[i4] = clamp01(r);
        col[i4 + 1] = clamp01(g);
        col[i4 + 2] = clamp01(b);
    }

    return applyWorldTriplanarUvs(geo, 2.35);
}

/**
 * Small chamfered 3D voxel pedestal to anchor gate pillars onto the road.
 */
export function buildGatePedestalGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();
    for (let x = -2; x <= 2; x++) {
        for (let z = -2; z <= 2; z++) {
            if (Math.abs(x) === 2 && Math.abs(z) === 2) continue;
            g.set(x, 0, z, '#182b38');
            if (Math.abs(x) <= 1 && Math.abs(z) <= 1) {
                g.set(x, 1, z, '#3c6882');
                g.set(x, 2, z, '#e2b657');
            }
        }
    }
    const V = 0.085;
    return g.build(V, V, V, 0, 0, 0);
}


export type VoxelGateKind = 'add' | 'sub' | 'mul' | 'div';

const GATE_PALETTE: Record<VoxelGateKind, {
    neon: string;
    core: string;
    panel: string;
    ornament: string;
}> = {
    add: { neon: '#3cf0ae', core: '#c9ffeb', panel: '#1f5e4e', ornament: '#258a6a' },
    sub: { neon: '#ff6d47', core: '#ffd4c4', panel: '#78322a', ornament: '#a33a2c' },
    mul: { neon: '#45b8ff', core: '#cceeff', panel: '#2a4f87', ornament: '#2b5ea3' },
    div: { neon: '#c96eff', core: '#f0d1ff', panel: '#593375', ornament: '#733e99' },
};

/**
 * Fine additive glow voxel layer for weapon crates (R = 11, V = 0.0543m):
 * faceted crystal emblems, equatorial conduit corners, and floating arcane diamond crown.
 */
export function buildCrateGlowGeometry(tier: 0 | 1 | 2): VoxelGeometryData {
    const g = new VoxelGrid();
    const tierPalette: Record<0 | 1 | 2, { main: string; glow: string }> = {
        0: { main: '#4ec2ff', glow: '#d6f5ff' },
        1: { main: '#ffe159', glow: '#fff8cc' },
        2: { main: '#ff8c38', glow: '#ffe0b8' },
    };
    const tc = tierPalette[tier];
    const R = 11;

    for (const [nx, nz] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
        const cx = nx * (R + 1);
        const cz = nz * (R + 1);
        g.set(cx, 11, cz, tc.glow, true);
        g.set(cx, 10, cz, tc.main, true);
        g.set(cx, 12, cz, tc.main, true);
        if (nx === 0) {
            g.set(-1, 11, cz, tc.main, true);
            g.set(1, 11, cz, tc.main, true);
            g.set(-2, 11, cz, tc.main, true);
            g.set(2, 11, cz, tc.main, true);
        } else {
            g.set(cx, 11, -1, tc.main, true);
            g.set(cx, 11, 1, tc.main, true);
            g.set(cx, 11, -2, tc.main, true);
            g.set(cx, 11, 2, tc.main, true);
        }
    }

    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            for (const y of [10, 11, 12]) {
                g.set(sx * (R + 1), y, sz * (R - 2), tc.main, true);
                g.set(sx * (R - 2), y, sz * (R + 1), tc.main, true);
            }
        }
    }

    g.set(0, 23, 0, tc.glow, true);
    g.set(0, 25, 0, tc.main, true);
    g.set(0, 26, 0, tc.glow, true);
    g.set(-1, 26, 0, tc.main, true);
    g.set(1, 26, 0, tc.main, true);
    g.set(0, 26, -1, tc.main, true);
    g.set(0, 26, 1, tc.main, true);
    g.set(0, 27, 0, tc.glow, true);
    g.set(0, 28, 0, tc.main, true);
    if (tier >= 1) {
        g.set(0, 29, 0, tc.glow, true);
    }

    const V = 1.25 / (R * 2 + 1);
    return g.build(V, V, V, 0, 0, 0);
}

/**
 * Hero-scale (V = 0.044m) 3D voxel math gate arch with finely chamfered armored pillars,
 * recessed beveled hexagonal plaque, and crisp kind-specific shoulder silhouettes.
 * Width ~2.04m, height ~1.89m, grounded at minPos.y = 0.
 */
export function buildGateArchGeometry(kind: VoxelGateKind): VoxelGeometryData {
    const g = new VoxelGrid();
    const pal = GATE_PALETTE[kind];

    for (const side of [-1, 1]) {
        for (let y = 0; y <= 27; y++) {
            const isBase = y <= 3;
            const xMin = isBase ? 15 : 16;
            const xMax = isBase ? 23 : 20 + (y <= 8 ? 1 : 0);
            for (let dx = xMin; dx <= xMax; dx++) {
                const x = side * dx;
                for (let z = -3; z <= 3; z++) {
                    if (!isBase && Math.abs(z) === 3 && (dx === xMin || dx === xMax)) continue;
                    if (isBase && Math.abs(z) === 3 && dx === xMax && y === 3) continue;
                    const plate = !isBase && y % 5 === 0 && dx === xMin;
                    const rivet = isBase && y === 2 && Math.abs(z) === 3 && (dx === 17 || dx === 21);
                    const hex = rivet
                        ? '#a4c7d9'
                        : plate
                            ? '#3f5f73'
                            : dx === xMax || y === 0
                                ? '#13222e'
                                : (y + dx) % 4 === 0 ? '#2b4657' : '#1f3545';
                    g.set(x, y, z, hex);
                }
            }
        }
    }

    for (let x = -22; x <= 22; x++) {
        const ax = Math.abs(x);
        const yBot = ax <= 14 ? 26 : ax <= 17 ? 27 : 28;
        const yTop = ax <= 14 ? 38 : ax <= 18 ? 37 : 34;
        for (let y = yBot; y <= yTop; y++) {
            for (let z = -3; z <= 3; z++) {
                if (Math.abs(z) === 3 && (y === yTop || y === yBot)) continue;
                const inPlaque = ax <= 12 && y >= 28 && y <= 36 && (ax <= 10 || (y >= 30 && y <= 34));
                if (inPlaque && Math.abs(z) <= 1) {
                    g.set(x, y, z, y === 36 ? pal.neon : pal.panel);
                } else if (inPlaque && Math.abs(z) >= 2) {
                    continue;
                } else {
                    const bevel = y === yTop || y === yBot || ax >= 19;
                    g.set(x, y, z, bevel ? '#152531' : '#2a4657');
                }
            }
        }
    }

    for (const side of [-1, 1]) {
        if (kind === 'add') {
            const pts: readonly (readonly [number, number])[] = [
                [20, 34], [21, 35], [22, 36], [23, 37], [23, 38], [24, 39], [24, 40], [24, 41], [24, 42],
            ];
            for (const [dx, y] of pts) {
                g.set(side * dx, y, 0, pal.ornament);
                g.set(side * dx, y, -1, pal.ornament);
            }
        } else if (kind === 'sub') {
            const spikes: readonly (readonly [number, number])[] = [
                [21, 31], [22, 32], [23, 33], [24, 34],
                [20, 34], [21, 36], [22, 37], [23, 38],
                [19, 36], [20, 38], [20, 40], [21, 41],
            ];
            for (const [dx, y] of spikes) {
                g.set(side * dx, y, 0, pal.ornament);
                g.set(side * dx, y, -1, pal.ornament);
            }
        } else if (kind === 'mul') {
            for (let dy = 0; dy <= 10; dy++) {
                const dx = 21 + Math.floor(dy / 3);
                g.set(side * dx, 30 + dy, 0, pal.ornament);
                g.set(side * dx, 30 + dy, -1, pal.ornament);
                if (dy <= 6) g.set(side * (dx + 1), 29 + dy, 0, '#1e3e6b');
            }
        } else {
            for (const cy of [32, 39]) {
                for (let dx = 21; dx <= 24; dx++) {
                    for (let dy = -2; dy <= 2; dy++) {
                        if (Math.abs(dx - 22.5) + Math.abs(dy) > 2.6) continue;
                        g.set(side * dx, cy + dy, 0, pal.ornament);
                        if (dx === 22 || dx === 23) g.set(side * dx, cy + dy, -1, pal.ornament);
                    }
                }
            }
        }
    }

    const V = 0.044;
    return g.build(V, V, V, 0, -0.5, 0, true);
}

/**
 * Hero-scale (V = 0.044m) additive glow conduit & crystal trim overlay for 3D voxel gates.
 * Offset cleanly outside the solid gate arch (z = ±4) so there is zero Z-fighting.
 */
export function buildGateGlowGeometry(kind: VoxelGateKind): VoxelGeometryData {
    const g = new VoxelGrid();
    const pal = GATE_PALETTE[kind];

    for (const side of [-1, 1]) {
        for (let y = 4; y <= 26; y++) {
            const hex = y % 5 === 0 ? pal.core : pal.neon;
            g.set(side * 19, y, -4, hex, true);
            g.set(side * 19, y, 4, hex, true);
        }
        g.set(side * 19, 3, -4, pal.core, true);
        g.set(side * 20, 3, -4, pal.neon, true);

        if (kind === 'add') {
            g.set(side * 24, 41, -2, pal.core, true);
            g.set(side * 24, 42, -1, pal.core, true);
            g.set(side * 23, 38, -2, pal.neon, true);
        } else if (kind === 'sub') {
            g.set(side * 24, 34, -2, pal.core, true);
            g.set(side * 23, 38, -2, pal.core, true);
            g.set(side * 21, 41, -2, pal.core, true);
        } else if (kind === 'mul') {
            for (let dy = 2; dy <= 10; dy += 2) {
                const dx = 21 + Math.floor(dy / 3);
                g.set(side * dx, 30 + dy, -2, dy >= 8 ? pal.core : pal.neon, true);
            }
        } else {
            g.set(side * 22, 32, -2, pal.core, true);
            g.set(side * 22, 39, -2, pal.core, true);
            g.set(side * 24, 32, -1, pal.neon, true);
            g.set(side * 24, 39, -1, pal.neon, true);
        }
    }

    for (let x = -14; x <= 14; x++) {
        const isEdge = Math.abs(x) >= 12;
        g.set(x, 38, -4, isEdge ? pal.core : pal.neon, true);
        g.set(x, 38, 4, isEdge ? pal.core : pal.neon, true);
        if (Math.abs(x) <= 11) {
            g.set(x, 27, -4, pal.neon, true);
            g.set(x, 27, 4, pal.neon, true);
        }
    }

    const V = 0.044;
    return g.build(V, V, V, 0, -0.5, 0, true);
}

