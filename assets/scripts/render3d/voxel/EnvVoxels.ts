import { VoxelGrid, hashInt, type VoxelGeometryData } from './VoxelGrid';

function clamp01(v: number): number {
    return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * 6-step harmonized slate-teal masonry palette with optional vertical height shift.
 * Narrower adjacent value steps avoid harsh blocky contrast while keeping crisp voxel relief.
 */
function stoneTone(x: number, y: number, z: number, dark = false, heightT = 0.5): string {
    const h = hashInt(x, y, z);
    const lift = (heightT - 0.5) * 0.14;
    const t = clamp01(h + lift);
    if (dark) {
        if (t > 0.82) return '#274558';
        if (t > 0.60) return '#223d4f';
        if (t > 0.38) return '#1d3545';
        if (t > 0.18) return '#182e3d';
        return '#142735';
    }
    if (t > 0.86) return '#3c667e';
    if (t > 0.68) return '#355c73';
    if (t > 0.48) return '#2e5268';
    if (t > 0.28) return '#28485c';
    if (t > 0.12) return '#223f52';
    return '#1d3748';
}

/**
 * Ornate fine-voxel subway arch bay (V = 0.095m): chamfered fluted stone pillars,
 * stepped base plinths, flared brass-trimmed capitals, smooth elliptical voussoir arch,
 * and sculpted antique-gold keystone. Hanging lanterns are merged separately at hero scale (V = 0.044m).
 * Width ~9.8m (X in [-4.9..4.9]), height ~5.0m, Z centered around 0.
 */
export function buildArchBayGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();
    const V = 0.095; // ~9.5 cm fine architectural voxels (~1.5x finer than before)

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
                        ? '#3b647b'
                        : y === 8 && (Math.abs(dx) === 3 || Math.abs(dz) === 3)
                            ? '#2e5166'
                            : stoneTone(side * 3 + Math.floor(dx / 2), Math.floor(y / 2), 1, y <= 7, ht);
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
                    // Fine vertical fluting grooves on pillar faces
                    const groove = !isCollar && ((dx === 0 && Math.abs(dz) === 3) || (dz === 0 && Math.abs(dx) === 3));
                    if (groove) continue;
                    if (isCollar) {
                        const rivet = (Math.abs(dx) === 2 && Math.abs(dz) === 3) || (Math.abs(dz) === 2 && Math.abs(dx) === 3);
                        const rim = y === 19 || y === 31;
                        g.set(cx + dx, y, cz + dz, rivet ? '#a2c4d4' : rim ? '#2c4c60' : '#1b3140');
                    } else {
                        g.set(cx + dx, y, cz + dz, stoneTone(side * 5 + Math.sign(dx), drum, 2, false, ht));
                    }
                }
            }
            if (isCollar && (y === 18 || y === 30)) {
                g.set(cx - 3, y, cz - 2, '#5a849b');
                g.set(cx + 3, y, cz - 2, '#5a849b');
            }
        }

        // Flared multi-step stone pillar capital & antique-brass frieze (y = 34..37)
        for (let y = 34; y <= 37; y++) {
            const rad = y === 37 ? 4 : 3;
            for (let dx = -rad; dx <= rad; dx++) {
                for (let dz = -3; dz <= 3; dz++) {
                    if (Math.abs(dx) === rad && Math.abs(dz) === 3) continue;
                    const isBrass = y === 35 && (Math.abs(dx) === 3 || Math.abs(dz) === 3);
                    const isCrown = y === 37;
                    g.set(cx + dx, y, cz + dz, isBrass ? '#c29a50' : isCrown ? '#3c657c' : '#2d5065');
                }
            }
        }
    }

    // Smooth elliptical stone arch across x = -51..+51 with alternating voussoirs & sculpted keystone
    for (let ix = -51; ix <= 51; ix++) {
        const normX = Math.abs(ix) / 50;
        const archUnder = Math.round(35 + Math.sqrt(Math.max(0, 1 - normX * normX)) * 12.8);
        const topY = 53;
        const isKeystone = Math.abs(ix) <= 3;
        const voussoir = Math.floor((ix + 54) / 4);

        for (let y = archUnder; y <= topY; y++) {
            const depth = y <= archUnder + 1 || y >= 51 ? 3 : 2;
            const ht = (y - 5) / 48;
            for (let dz = -depth; dz <= depth; dz++) {
                if (y === topY && Math.abs(dz) === 3) continue;
                if (y === archUnder && Math.abs(dz) === 3 && Math.abs(ix) % 2 === 1) continue;
                let hex: string;
                if (isKeystone && y <= archUnder + 5) {
                    if (y >= archUnder + 1 && y <= archUnder + 2 && Math.abs(ix) <= 1) hex = '#f6dc8e';
                    else if (y === archUnder || y === archUnder + 3) hex = '#cfa44e';
                    else hex = '#ad8336';
                } else if (y === archUnder) {
                    hex = voussoir % 2 === 0 ? '#457189' : '#386077';
                } else if (y === archUnder + 1 && Math.abs(dz) >= 2) {
                    hex = voussoir % 2 === 0 ? '#375e74' : '#2e5166';
                } else {
                    hex = stoneTone(voussoir, Math.floor(y / 3), 0, y >= 50, ht);
                }
                g.set(ix, y, dz, hex);
            }
        }
    }

    return g.build(V, V, V, 0, 0, 0, false, 8);
}

/**
 * Hero-scale (V = 0.044m) wrought-iron scroll bracket & warm-glass hanging tunnel lantern.
 * Centered on lantern core (0, 0, 0); bracket extends toward +X (rotate Y=180 for -X pillar).
 */
export function buildWallLanternGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();
    const V = 0.044;

    // Wrought-iron mounting bracket extending from pillar (+X = 11..12) to lantern (x = 0)
    for (let x = 0; x <= 11; x++) {
        g.set(x, 7, 0, x % 3 === 0 ? '#476e84' : '#2a4658');
        if (x >= 7) g.set(x, 6, 0, '#1e3444');
        if (x >= 10) {
            for (let y = 3; y <= 9; y++) g.set(x, y, 0, y === 6 ? '#9ebfd1' : '#1d3240');
        }
    }
    // Curved diagonal iron scroll brace under the bracket
    for (const [bx, by] of [[3, 6], [4, 5], [5, 5], [6, 4], [7, 4], [8, 3], [9, 3]] as const) {
        g.set(bx, by, 0, '#2c4a5d');
    }
    // Hanging chain & stepped iron cap finial (y = 3..6)
    g.set(0, 6, 0, '#1c2d38');
    g.set(0, 5, 0, '#2a4354');
    for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
            const d = Math.abs(dx) + Math.abs(dz);
            if (d <= 2) g.set(dx, 4, dz, '#263f50');
            if (d <= 3) g.set(dx, 3, dz, '#1a2c38');
        }
    }
    // Warm multi-tone glass body with delicate corner iron mullions (y = -2..2)
    for (let y = -2; y <= 2; y++) {
        for (let dx = -2; dx <= 2; dx++) {
            for (let dz = -2; dz <= 2; dz++) {
                const isCorner = Math.abs(dx) === 2 && Math.abs(dz) === 2;
                if (isCorner) {
                    g.set(dx, y, dz, '#1c2f3d');
                    continue;
                }
                const outer = Math.abs(dx) === 2 || Math.abs(dz) === 2;
                if (outer) {
                    const hex = y >= 1 ? '#ffe89c' : y === 0 ? '#ffd269' : '#e69b45';
                    g.set(dx, y, dz, hex, true);
                } else {
                    g.set(dx, y, dz, '#fff8dc', true);
                }
            }
        }
    }
    // Stepped bottom iron tray & finial tip (y = -5..-3)
    for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
            const d = Math.abs(dx) + Math.abs(dz);
            if (d <= 3) g.set(dx, -3, dz, '#1a2c38');
            if (d <= 1) g.set(dx, -4, dz, '#2b475a');
        }
    }
    g.set(0, -5, 0, '#456a80');

    return g.build(V, V, V, 0, 0, 0);
}

/**
 * 3D relief tunnel side wall + ceiling haunch segment (one side, +X; rotate Y=180 for -X).
 * Includes stone wainscoting dado rail, framed arched grate alcove, dual copper/steel conduits,
 * soft 3-tone teal damp moss, and stepped vaulted ceiling cornice.
 * Length = BAY_LEN (4.7m), voxel Z = 0..31 (step 0.146875m).
 */
export function buildWallBayGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();
    const VZ = 4.7 / 32;
    const VX = 0.14;
    const VY = 0.145;

    for (let z = 0; z < 32; z++) {
        for (let y = 3; y <= 34; y++) {
            const ht = (y - 3) / 31;
            const isAlcoveBox = z >= 11 && z <= 20 && y >= 10 && y <= 22;
            const alcoveArch = isAlcoveBox && (y <= 19 || (Math.abs(z - 15.5) <= 4.5 - (y - 19) * 1.1));

            if (alcoveArch) {
                // Soft deep-sea recessed niche backplate with subtle turquoise seepage near sill
                const backHex = y <= 12
                    ? '#122836'
                    : y <= 17
                        ? '#102330'
                        : '#0d1d29';
                g.set(2, y, z, backHex);
                // Refined iron lattice grille (vertical bars + horizontal transom)
                const vBar = z === 13 || z === 16 || z === 18;
                const hBar = y === 14 && z >= 12 && z <= 19;
                if ((vBar && y >= 11 && y <= 19) || hBar) {
                    g.set(1, y, z, hBar ? '#32556b' : '#28475b');
                }
                continue;
            }

            // Sculpted stone molding frame & sill around alcove
            const isAlcoveSill = y === 9 && z >= 10 && z <= 21;
            const isAlcoveJamb = (z === 10 || z === 21) && y >= 10 && y <= 20;
            const isAlcoveArchTrim = !alcoveArch && y >= 19 && y <= 23 && z >= 10 && z <= 21
                && Math.abs(z - 15.5) <= 5.6 - (y - 19) * 1.05;
            if (isAlcoveSill || isAlcoveJamb || isAlcoveArchTrim) {
                g.set(1, y, z, '#244153');
                g.set(0, y, z, isAlcoveSill ? '#3d667e' : '#32576d');
                continue;
            }

            // Stone wainscoting dado rail (y = 7..8) separating damp plinth from upper wall
            if (y === 7 || y === 8) {
                g.set(1, y, z, '#1d3646');
                g.set(0, y, z, y === 8 ? '#3a637a' : '#29495d');
                continue;
            }

            // Lower damp foundation courses (y = 3..6)
            if (y <= 6) {
                const blockIdx = Math.floor(z / 4);
                const joint = z % 4 === 0 || y === 3;
                g.set(1, y, z, joint ? '#172b38' : stoneTone(blockIdx, y, 4, true, ht));
                if (!joint && y >= 4 && hashInt(blockIdx, y, 13) > 0.62) {
                    g.set(0, y, z, stoneTone(blockIdx, y, 5, true, ht));
                }
                continue;
            }

            // Upper cornice molding leading into ceiling haunch (y = 31..32)
            if (y === 31 || y === 32) {
                g.set(1, y, z, '#1b3343');
                if (y === 31 || z % 2 === 0) g.set(0, y, z, '#2e5267');
                continue;
            }

            const course = Math.floor(y / 4);
            const stagger = course % 2 === 1 ? 3 : 0;
            const brickIdx = Math.floor((z + stagger) / 6);
            const brickU = (z + stagger) % 6;
            const brickV = y % 4;
            const isMortar = brickU === 0 || brickV === 0;
            const protrude = !isMortar && hashInt(course, brickIdx, 7) > 0.56;

            g.set(1, y, z, isMortar ? '#1c3444' : stoneTone(brickIdx, course, 1, false, ht));
            if (protrude) {
                g.set(0, y, z, stoneTone(brickIdx, course, 0, false, ht));
            }
        }

        // Main horizontal steel conduit pipe (y = 24..25) with riveted bracket clamps
        const clamp = z % 8 === 0;
        g.set(0, 24, z, clamp ? '#1a303f' : '#2f596f');
        g.set(0, 25, z, clamp ? '#527f96' : '#43758e');
        if (clamp) {
            g.set(-1, 24, z, '#213a4b');
            g.set(-1, 25, z, '#6292aa');
        }

        // Companion thin weathered bronze/brass pressure line (y = 27) for subtle warm-cool harmony
        const warmClamp = (z + 4) % 8 === 0;
        g.set(0, 27, z, warmClamp ? '#b5904e' : '#735f48');

        // Soft 3-tone teal-jade damp moss clusters near foundation base (y = 3..6)
        const mossSeed = hashInt(z, 5, 99);
        if (mossSeed > 0.64) {
            g.set(0, 3, z, '#1d4d4d');
            if (mossSeed > 0.72) g.set(0, 4, z, '#286a67');
            if (mossSeed > 0.84) g.set(0, 5, z, '#3b8c85');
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
                g.set(-dx, y, z, isRib ? '#31566c' : stoneTone(xBand, zBand, 3, true, 0.25));
            }
        }
        // Overhead hanging conduit pipe at dx = 14
        g.set(-14, 33, z, z % 8 === 0 ? '#5d8ca3' : '#244559');
    }

    return g.build(VX, VY, VZ, 0, 0, 0, false, 6);
}

/**
 * Fine 3D voxel subway platform edge segment (+X side; rotate Y=180 for -X).
 * 2x finer grid (V = 0.05875m, VY = 0.06m) for crisp beveled antique-brass safety curb,
 * fine tactile warning grooves, beveled stone deck, and recessed under-curb conduit niche.
 * Length = ROW_Z (2.35m), Z = 0..39, grounded at y = 0..0.54m (sits at y = 0.06 -> 0.60m).
 */
export function buildPlatformSegGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();
    const V = 2.35 / 40;
    const VY = 0.06;

    for (let z = 0; z < 40; z++) {
        const stripe = Math.floor(z / 8) % 2 === 0;
        const stripeEdge = z % 8 === 0 || z % 8 === 7;
        // Overhanging 2-step chamfered curb slab (y = 6..8)
        for (let x = 0; x <= 33; x++) {
            if (x === 0) {
                g.set(x, 7, z, stripe ? '#a37e3c' : '#1e3443');
                g.set(x, 8, z, stripe ? (stripeEdge ? '#cfa858' : '#e2bf6e') : '#2b475a');
                continue;
            }
            if (x <= 2) {
                g.set(x, 8, z, stripe ? (x === 2 ? '#bd964c' : '#d6b262') : '#243d4e');
                g.set(x, 7, z, '#1b303f');
                if (x >= 1) g.set(x, 6, z, '#172a38');
            } else if (x === 3 || x === 4) {
                // Fine tactile coping strip separating brass curb from stone deck
                const groove = x === 3 && z % 2 === 0;
                g.set(x, 8, z, groove ? '#223a4b' : '#315469');
                g.set(x, 7, z, '#1a2f3d');
                g.set(x, 6, z, '#162835');
            } else if (x >= 29) {
                // Wall-side cable trunking & drainage coping
                g.set(x, 8, z, x === 29 ? '#1c3343' : '#28475b');
                g.set(x, 7, z, '#192d3b');
            } else {
                const joint = z % 10 === 0 || x % 10 === 0;
                const tileX = Math.floor(x / 10);
                const tileZ = Math.floor(z / 10);
                g.set(x, 8, z, joint ? '#1c3242' : stoneTone(tileX, 4, tileZ, false, 0.55));
                g.set(x, 7, z, '#1b303f');
            }
        }

        // Recessed supporting wall, slender brackets & recessed conduit pipe under overhang (y = 0..5)
        const bracket = z % 20 === 9 || z % 20 === 10;
        for (let y = 0; y <= 5; y++) {
            if (bracket) {
                g.set(2, y, z, y >= 4 ? '#385e75' : '#29485c');
                if (y >= 4) g.set(1, y, z, '#32556b');
            }
            const isPipe = y === 3 && !bracket;
            g.set(3, y, z, y === 0 ? '#11212e' : isPipe ? '#294b60' : '#182c3b');
        }
    }

    return g.build(V, VY, V, 0, -0.5, 0, false, 10);
}

/**
 * Fine 3D voxel 3-lane subway track segment (108 x 40 voxels: VX = 0.0597m, VZ = 0.05875m).
 * 2x finer spatial precision for sleek 6cm lane rails, narrow hairline slab joints,
 * crisp 12cm recessed cyan guide strips, and compact greedy-meshed face count (<700 faces).
 */
export function buildRoadSegGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();
    const VX = 6.45 / 108;
    const VZ = 2.35 / 40;
    const VY = 0.045;

    for (let x = -54; x < 54; x++) {
        const absX = Math.abs(x + 0.5);
        const isOuterGutter = absX >= 51.5;
        const isLaneDivider = Math.abs(absX - 18) <= 0.6;
        const isBeaconRim = absX >= 1.2 && absX <= 2.2;
        const inCenterLane = absX < 18;

        for (let z = 0; z < 40; z++) {
            // Base bed voxel (softer deep slate so narrow hairline joints never strobe black)
            g.set(x, 0, z, inCenterLane ? '#1c3445' : '#172c3a');

            // Outer recessed 6cm drainage slot & curb shoulder
            if (isOuterGutter) {
                if (absX < 52.6) g.set(x, 1, z, z % 10 === 0 ? '#1e3647' : '#28475a');
                continue;
            }

            // Sleek 6cm steel lane-divider rail with fine 6cm x 12cm cyan guide ticks
            if (isLaneDivider) {
                g.set(x, 1, z, '#244153');
                const tick = (z >= 8 && z <= 9) || (z >= 28 && z <= 29);
                g.set(x, 2, z, tick ? '#88eceb' : '#4a8ca6', tick);
                continue;
            }

            // Sleek 12cm center-lane glowing aqua guide strip
            if (inCenterLane && (x === -1 || x === 0)) {
                const beacon = (z >= 5 && z <= 13) || (z >= 25 && z <= 33);
                if (beacon) {
                    const isCore = (z >= 7 && z <= 11) || (z >= 27 && z <= 31);
                    g.set(x, 1, z, isCore ? '#bdfef9' : '#4fd1cc', true);
                    continue;
                }
                g.set(x, 1, z, '#203c4e');
                continue;
            }

            // Fine 6cm beveled teal housing flanking the center guide strip
            if (isBeaconRim) {
                const nearBeacon = (z >= 5 && z <= 13) || (z >= 25 && z <= 33);
                if (z % 10 === 0) continue;
                g.set(x, 1, z, nearBeacon ? '#326073' : '#2a4d62');
                continue;
            }

            // Narrow 5.9cm cross-slab expansion seam every 10 voxels along Z
            if (z % 10 === 0) continue;

            const tileX = Math.floor((x + 54) / 6);
            const tileZ = Math.floor(z / 10);
            const h = hashInt(tileX, tileZ, inCenterLane ? 1 : 2);
            const hex = inCenterLane
                ? (h > 0.72 ? '#3d6982' : h > 0.42 ? '#365f77' : h > 0.18 ? '#30556b' : '#2b4d62')
                : (h > 0.72 ? '#31566c' : h > 0.42 ? '#2b4d61' : h > 0.18 ? '#254457' : '#213d4f');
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

/**
 * Grand 3D voxel station exit archway with stepped arch curve & smooth multi-tone cyan portal core.
 */
export function buildExitGateGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();
    const V = 0.105;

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
                    const gold = ax === 16 || y === archInnerY || (ax <= 3 && y <= archInnerY + 3);
                    g.set(x, y, z, gold ? (ax <= 2 ? '#f2d482' : '#cfa44e') : stoneTone(Math.floor(x / 2), Math.floor(y / 2), z, y <= 4, ht));
                }
            } else {
                // Smooth 5-band glowing cyan-to-pearl portal curtain inside the archway
                const dist = Math.hypot(x / 15.5, (y - 16.5) / 19.5);
                const hex = dist < 0.30
                    ? '#e2fffc'
                    : dist < 0.54
                        ? '#a3f8f0'
                        : dist < 0.76
                            ? '#56dcd5'
                            : dist < 0.94
                                ? '#30a6a8'
                                : '#1f6f78';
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
};

/**
 * Zero-runtime-cost continuous vertex-color lighting bake + triplanar detail UVs for a merged static tunnel bay.
 * Evaluates seamless periodic warm lantern falloff (at z=0 and z=bayLen), coral bioluminescent
 * bounce light, vertical vault shading, and cool deep-sea crevice harmonization on every vertex.
 */
export function bakeTunnelBayLighting(
    geo: VoxelGeometryData,
    opts: TunnelBayLightOptions,
): VoxelGeometryData {
    const { bayLen, coralZ, leftCoralRose } = opts;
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
    const roseRgb: readonly [number, number, number] = [0.96, 0.44, 0.66];
    const jadeRgb: readonly [number, number, number] = [0.28, 0.90, 0.84];
    const leftRgb = leftCoralRose ? roseRgb : jadeRgb;
    const rightRgb = leftCoralRose ? jadeRgb : roseRgb;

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

        // Preserve pure emissive highlights (lantern glass cores, coral glowing tips)
        const maxCh = Math.max(r, g, b);
        const emissiveMask = clamp01((maxCh - 0.68) / 0.18);
        const invEm = 1 - emissiveMask;

        // 1. Soft cool-indigo shadow harmonization in recessed AO cavities
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const shadowT = clamp01((0.28 - lum) / 0.24) * invEm;
        r *= 1 - 0.05 * shadowT;
        g += 0.010 * shadowT;
        b += 0.026 * shadowT;

        // 2. Smooth vertical height atmosphere (grounded damp base -> clear mid -> deep vault)
        const lowShade = py < 0.95 ? 0.86 + 0.14 * clamp01(py / 0.95) : 1.0;
        const highShade = py > 3.7 ? 1.0 - 0.22 * clamp01((py - 3.7) / 1.55) : 1.0;
        const vMul = 1 - (1 - lowShade * highShade) * invEm;
        r *= vMul;
        g *= vMul;
        b *= vMul + (1 - vMul) * 0.28; // subtle cool retention in upper vault shadow

        // 3. Seamless periodic warm lantern light falloff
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
            r += wAmt * (0.28 + r * 0.58);
            g += wAmt * (0.20 + g * 0.44);
            b += wAmt * (0.07 + b * 0.18);
        }

        // 4. Soft coral bioluminescent bounce light on nearby alcove/planter/wall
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
            const cAmt = att * wrap * 0.20 * invEm;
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
export function bakeRoadChunkLighting(geo: VoxelGeometryData): VoxelGeometryData {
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
        r *= trackMul;
        g *= trackMul;
        b *= trackMul + (1 - trackMul) * 0.25;

        // Subtle warm lantern spill across upper platform decks (|x| in 3.2..4.8, y > 0.40)
        if (absX > 3.15 && py > 0.40) {
            const pNorm = 1 - Math.abs(absX - 4.0) / 1.1;
            const pAtt = clamp01(pNorm);
            const spill = pAtt * pAtt * 0.11 * invEm;
            r += spill * 0.92;
            g += spill * 0.68;
            b += spill * 0.26;
        }

        // Cool-indigo ambient lift in deep recesses & under-platform kickplates
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const shadowT = clamp01((0.24 - lum) / 0.22) * invEm;
        g += 0.008 * shadowT;
        b += 0.022 * shadowT;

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

