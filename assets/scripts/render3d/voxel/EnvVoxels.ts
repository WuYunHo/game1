import { VoxelGrid, fillEllipsoid, hashInt, type VoxelGeometryData } from './VoxelGrid';

function stoneTone(x: number, y: number, z: number, dark = false): string {
    const h = hashInt(x, y, z);
    if (dark) {
        if (h > 0.78) return '#274659';
        if (h > 0.35) return '#1f394a';
        return '#172b38';
    }
    if (h > 0.82) return '#3c6882';
    if (h > 0.52) return '#2f546b';
    if (h > 0.22) return '#254457';
    return '#1d3747';
}

/**
 * Ornate voxel subway arch bay: chamfered stone pillars, stepped base plinths,
 * riveted iron rings, smooth stepped arch curve with gold keystone, and wall lanterns.
 * Width ~9.8m (X in [-4.9..4.9]), height ~5.0m, Z centered around 0.
 */
export function buildArchBayGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();
    const V = 0.14; // 14 cm fine voxels

    // Pillars at x = ±33..±37 (approx ±4.62..5.18m), sitting on platform (y >= 3..35)
    for (const side of [-1, 1]) {
        const cx = side * 34;
        const cz = 0;

        // 3-tier stepped chamfered base plinth (y = 3..7)
        for (let y = 3; y <= 7; y++) {
            const rad = y <= 4 ? 3 : y <= 6 ? 2 : 2;
            for (let dx = -rad; dx <= rad; dx++) {
                for (let dz = -rad; dz <= rad; dz++) {
                    if (Math.abs(dx) === rad && Math.abs(dz) === rad) continue; // chamfered corners
                    g.set(cx + dx, y, cz + dz, y === 7 ? '#3d6982' : stoneTone(side, Math.floor(y / 2), 1, y <= 4));
                }
            }
        }

        // Chamfered & fluted stone column shaft (y = 8..25)
        for (let y = 8; y <= 25; y++) {
            const isCollar = y === 12 || y === 13 || y === 21 || y === 22;
            const drum = Math.floor(y / 4);
            for (let dx = -2; dx <= 2; dx++) {
                for (let dz = -2; dz <= 2; dz++) {
                    if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue; // octagonal chamfer
                    // Subtle vertical stone groove on center faces
                    const groove = !isCollar && ((dx === 0 && Math.abs(dz) === 2) || (dz === 0 && Math.abs(dx) === 2));
                    if (groove) continue;
                    if (isCollar) {
                        const rivet = (Math.abs(dx) === 1 && Math.abs(dz) === 2) || (Math.abs(dz) === 1 && Math.abs(dx) === 2);
                        g.set(cx + dx, y, cz + dz, rivet ? '#82b2c9' : '#182b38');
                    } else {
                        g.set(cx + dx, y, cz + dz, stoneTone(side, drum, 2));
                    }
                }
            }
            // Extra iron collar corner nubs
            if (isCollar && y === 12) {
                g.set(cx - 2, y, cz - 2, '#4d778f');
                g.set(cx + 2, y, cz - 2, '#4d778f');
            }
        }

        // Stepped stone capital & lantern bracket (y = 18..20)
        const dir = -side; // inward toward track
        g.set(cx + dir * 2, 19, cz, '#1c2f3d');
        g.set(cx + dir * 3, 19, cz, '#2d495c');
        g.set(cx + dir * 4, 19, cz, '#2d495c');
        g.set(cx + dir * 4, 18, cz, '#182936');
        // Voxel lantern body hanging below bracket (y = 15..17)
        g.set(cx + dir * 4, 17, cz, '#141414');
        for (let dx = -1; dx <= 1; dx++) {
            for (let dz = -1; dz <= 1; dz++) {
                const edge = Math.abs(dx) === 1 && Math.abs(dz) === 1;
                if (!edge) g.set(cx + dir * 4 + dx, 16, cz + dz, dx === 0 && dz === 0 ? '#fff4bd' : '#ffd15c', true);
                if (!edge) g.set(cx + dir * 4 + dx, 15, cz + dz, '#182936');
            }
        }
    }

    // Smooth curved arch across x = -34..+34
    for (let ix = -35; ix <= 35; ix++) {
        const normX = Math.abs(ix) / 34;
        // Elliptical arch curve from y=25 at pillars to y=33 at center
        const archUnder = Math.round(24 + Math.sqrt(Math.max(0, 1 - normX * normX)) * 8.5);
        const topY = 36;
        const isKeystone = Math.abs(ix) <= 2;

        for (let y = archUnder; y <= topY; y++) {
            const depth = y === archUnder || y >= 35 ? 2 : 1;
            for (let dz = -depth; dz <= depth; dz++) {
                // Trim outer corners of arch molding for chamfered silhouette
                if (y === topY && Math.abs(dz) === 2) continue;
                if (y === archUnder && Math.abs(dz) === 2 && Math.abs(ix) % 2 === 1) continue;
                let hex: string;
                if (isKeystone && y <= archUnder + 3) {
                    hex = y === archUnder + 1 ? '#ffe57a' : '#c99738';
                } else if (y === archUnder) {
                    hex = '#43738c';
                } else {
                    hex = stoneTone(Math.floor((ix + 36) / 4), Math.floor(y / 2), 0, y >= 34);
                }
                g.set(ix, y, dz, hex);
            }
        }
    }

    return g.build(V, V, V, 0, 0, 0);
}

/**
 * 3D relief tunnel side wall + ceiling haunch segment (one side, +X; rotate Y=180 for -X).
 * Length = BAY_LEN (4.7m), voxel Z = 0..32 (step 0.146875m).
 */
export function buildWallBayGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();
    const VZ = 4.7 / 32;
    const VX = 0.14;
    const VY = 0.145;

    // Stone wall courses (y = 3..34, z = 0..31) with 3D protruding stone blocks & recessed mortar
    for (let z = 0; z < 32; z++) {
        for (let y = 3; y <= 34; y++) {
            const isAlcove = z >= 11 && z <= 20 && y >= 10 && y <= 22;
            const alcoveArch = isAlcove && (y <= 19 || (Math.abs(z - 15.5) <= 4.5 - (y - 19) * 1.1));

            if (alcoveArch) {
                // Recessed backplate + dark iron grate bars
                g.set(2, y, z, '#0b1924');
                if ((z === 13 || z === 16 || z === 18) && y >= 11 && y <= 19) {
                    g.set(1, y, z, '#223e4f');
                }
                continue;
            }

            const course = Math.floor(y / 4);
            const stagger = course % 2 === 1 ? 3 : 0;
            const brickIdx = Math.floor((z + stagger) / 6);
            const brickU = (z + stagger) % 6;
            const brickV = y % 4;
            const isMortar = brickU === 0 || brickV === 0;
            const protrude = !isMortar && hashInt(course, brickIdx, 7) > 0.55;

            g.set(1, y, z, isMortar ? '#192f3d' : stoneTone(brickIdx, course, 1, false));
            if (protrude) {
                g.set(0, y, z, stoneTone(brickIdx, course, 0, false));
            }
        }

        // Protruding horizontal iron conduit pipe along mid-wall (y = 24..25)
        const clamp = z % 8 === 0;
        g.set(0, 24, z, clamp ? '#13222e' : '#2d586e');
        g.set(0, 25, z, clamp ? '#4d7a91' : '#40758f');
        if (clamp) {
            g.set(-1, 24, z, '#1b3140');
            g.set(-1, 25, z, '#5a8da6');
        }

        // Moss / coral dampness specks near platform base (y = 4..6)
        if (hashInt(z, 5, 99) > 0.72) {
            g.set(0, 4, z, '#26736e');
            if (hashInt(z, 6, 99) > 0.5) g.set(0, 5, z, '#369991');
        }
    }

    // Curved ceiling haunch & overhead beam (x = -12..1, y = 32..36)
    for (let z = 0; z < 32; z++) {
        const isRib = z % 8 === 0;
        const zBand = Math.floor(z / 8);
        for (let dx = 0; dx <= 16; dx++) {
            const yBase = dx < 4 ? 32 : dx < 9 ? 34 : 35;
            const yFloor = isRib ? Math.max(31, yBase - 1) : yBase;
            const xBand = Math.floor(dx / 5);
            for (let y = yFloor; y <= 36; y++) {
                g.set(-dx, y, z, isRib ? '#2f546b' : stoneTone(xBand, zBand, 3, true));
            }
        }
        // Overhead hanging conduit pipe at dx = 14
        g.set(-14, 33, z, z % 8 === 0 ? '#57879e' : '#1f3e52');
    }

    return g.build(VX, VY, VZ, 0, 0, 0);
}

/**
 * 3D voxel subway platform edge segment (+X side; rotate Y=180 for -X).
 * Length = ROW_Z (2.35m), Z = 0..19 (voxel Z = 0.1175m).
 */
export function buildPlatformSegGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();
    const V = 2.35 / 20;

    // Platform sits from inner curb x=0 outward to x=16, height y=0..4 (0..0.48m)
    for (let z = 0; z < 20; z++) {
        const stripe = Math.floor(z / 4) % 2 === 0;
        // Overhanging chamfered top curb slab (y = 3..4)
        for (let x = 0; x <= 16; x++) {
            if (x === 0) {
                // Beveled curb lip at y=3..4 with gold/dark hazard blocks
                g.set(x, 3, z, stripe ? '#c99738' : '#182936');
                g.set(x, 4, z, stripe ? '#ffe57a' : '#253e4f');
                continue;
            }
            if (x === 1) {
                g.set(x, 4, z, stripe ? '#e2b657' : '#1c3140');
                g.set(x, 3, z, '#162733');
            } else {
                const joint = z % 5 === 0 || x % 5 === 0;
                g.set(x, 4, z, joint ? '#12222e' : stoneTone(x, 4, z, false));
                g.set(x, 3, z, '#1a2f3d');
            }
        }

        // Recessed supporting wall & brackets under the curb overhang (x = 1..16, y = 0..2)
        const bracket = z % 10 === 4 || z % 10 === 5;
        for (let y = 0; y <= 2; y++) {
            if (bracket) g.set(1, y, z, '#2b4a5e');
            g.set(2, y, z, y === 0 ? '#0d1a24' : '#162836');
        }
    }

    return g.build(V, 0.12, V, 0, 0, 0);
}

/**
 * 3D voxel 3-lane subway track segment (width = 6.45m -> 54 voxels, length = 2.35m -> 20 voxels).
 * Includes recessed stone sleepers, raised chamfered lane pavers, steel rails, and cyan center guide beacons.
 */
export function buildRoadSegGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();
    const VX = 6.45 / 54;
    const VZ = 2.35 / 20;
    const VY = 0.045;

    for (let x = -27; x < 27; x++) {
        const absX = Math.abs(x + 0.5);
        const isOuterEdge = absX >= 25.5;
        const isLaneDivider = Math.abs(absX - 9) <= 0.6;
        const inCenterLane = absX < 9;

        for (let z = 0; z < 20; z++) {
            // Base bed voxel
            g.set(x, 0, z, '#132430');

            // Steel rail bars along lane boundaries & track edges
            if (isOuterEdge || isLaneDivider) {
                g.set(x, 1, z, '#244152');
                g.set(x, 2, z, isLaneDivider ? '#55b8cc' : '#3d6980');
                continue;
            }

            // Center lane glowing cyan-teal subway guide beacons
            if (inCenterLane && (x === -1 || x === 0)) {
                const beacon = (z >= 2 && z <= 6) || (z >= 12 && z <= 16);
                if (beacon) {
                    g.set(x, 1, z, z === 2 || z === 12 ? '#9efcf4' : '#3ec6c0', true);
                    continue;
                }
                g.set(x, 1, z, '#1a3545');
                continue;
            }

            // Cross-sleeper grooves every 5 voxels along Z
            const sleeper = z % 5 === 0;
            if (sleeper) continue; // recessed dark stone joint

            const tileX = Math.floor((x + 27) / 3);
            const tileZ = Math.floor(z / 5);
            const h = hashInt(tileX, tileZ, inCenterLane ? 1 : 2);
            const hex = inCenterLane
                ? (h > 0.65 ? '#3e6b85' : h > 0.3 ? '#335a70' : '#2a4b5e')
                : (h > 0.65 ? '#2f5266' : h > 0.3 ? '#264457' : '#1f394a');
            g.set(x, 1, z, hex);
        }
    }

    return g.build(VX, VY, VZ, -0.5, 0, 0);
}

/**
 * 16x16x16 voxel arcane supply crate with chamfered edges, recessed panels,
 * gold rivets, and protruding glowing weapon-tier crystal emblem.
 */
export function buildCrateGeometry(tier: 0 | 1 | 2): VoxelGeometryData {
    const g = new VoxelGrid();
    const tierPalette: Record<0 | 1 | 2, { main: string; glow: string; dark: string }> = {
        0: { main: '#5ec2ff', glow: '#c9f0ff', dark: '#276594' },
        1: { main: '#ffe566', glow: '#fff8c4', dark: '#ad821f' },
        2: { main: '#ff9642', glow: '#ffd7ad', dark: '#9e4614' },
    };
    const tc = tierPalette[tier];
    const R = 7;

    for (let x = -R; x <= R; x++) {
        for (let y = 0; y <= 14; y++) {
            for (let z = -R; z <= R; z++) {
                const ax = Math.abs(x);
                const az = Math.abs(z);
                // Chamfer all 12 outer edges of the crate
                const edgeCount = (ax === R ? 1 : 0) + (az === R ? 1 : 0) + (y === 0 || y === 14 ? 1 : 0);
                if (edgeCount >= 2) continue;

                const onOuter = ax === R || az === R || y === 0 || y === 14;
                // Recess inner plank faces by 1 voxel for real 3D frame depth
                const inPanelX = ax === R && az <= 4 && y >= 3 && y <= 11 && !(y === 7 || y === 8);
                const inPanelZ = az === R && ax <= 4 && y >= 3 && y <= 11 && !(y === 7 || y === 8);
                const inPanelY = (y === 14) && ax <= 4 && az <= 4;
                if (inPanelX || inPanelZ || inPanelY) continue;

                // Corner brackets & gold rivets
                const isCorner = (ax >= 5 && az >= 5) || (ax >= 5 && (y <= 2 || y >= 12)) || (az >= 5 && (y <= 2 || y >= 12));
                const isRivet = (ax === 5 && az === 6 && (y === 2 || y === 12)) || (az === 5 && ax === 6 && (y === 2 || y === 12));

                if (isRivet) {
                    g.set(x, y, z, '#ffe985');
                } else if (y === 7 || y === 8) {
                    g.set(x, y, z, onOuter ? tc.main : tc.dark, onOuter);
                } else if (isCorner) {
                    g.set(x, y, z, '#241a38');
                } else {
                    g.set(x, y, z, hashInt(x, y, z) > 0.5 ? '#573c85' : '#462f6e');
                }
            }
        }
    }

    // Protruding diamond crystal emblems on front (-Z), back (+Z), sides (±X), and top (+Y)
    for (const [dx, dy, dz] of [[0, 7, -R], [0, 7, R], [-R, 7, 0], [R, 7, 0], [0, 14, 0]] as const) {
        g.set(dx, dy, dz, tc.glow, true);
        if (dx === 0 && dy === 7) {
            g.set(-1, 7, dz, tc.main, true);
            g.set(1, 7, dz, tc.main, true);
            g.set(0, 6, dz, tc.main, true);
            g.set(0, 8, dz, tc.main, true);
        }
    }

    const V = 1.25 / 15;
    return g.build(V, V, V, 0, 0, 0);
}

/**
 * 3D branching voxel coral cluster sitting inside a chamfered stone planter rim.
 */
export function buildCoralGeometry(rose: boolean): VoxelGeometryData {
    const g = new VoxelGrid();
    const stem = rose ? '#a8446c' : '#267874';
    const mid = rose ? '#db5c8c' : '#3cb5ad';
    const tip = rose ? '#ffa6c9' : '#8ef5ea';

    // Octagonal chamfered stone planter base (y = 0..2)
    for (let x = -4; x <= 4; x++) {
        for (let z = -4; z <= 4; z++) {
            const d = Math.abs(x) + Math.abs(z);
            if (d > 6) continue;
            g.set(x, 0, z, '#162936');
            if (d >= 5 || Math.abs(x) === 4 || Math.abs(z) === 4) {
                g.set(x, 1, z, '#2a4a5e');
                if ((x + z) % 2 === 0) g.set(x, 2, z, '#3b647d');
            } else {
                g.set(x, 1, z, '#10202b');
            }
        }
    }

    // Organic 3D branching coral arms
    const branches: Array<Array<readonly [number, number, number]>> = [
        [[0, 2, 0], [0, 3, 0], [0, 4, 0], [0, 5, 0], [-1, 6, 0], [-1, 7, 1], [-2, 8, 1], [-2, 9, 1], [-2, 10, 1]],
        [[0, 4, 0], [1, 5, 0], [1, 6, -1], [2, 7, -1], [2, 8, -1], [3, 9, -1]],
        [[0, 3, 0], [-1, 4, -1], [-2, 5, -1], [-3, 6, -1], [-3, 7, -1], [-3, 8, -2]],
        [[0, 4, 0], [0, 5, 1], [1, 6, 2], [1, 7, 2], [1, 8, 2]],
        [[1, 6, -1], [1, 7, 0], [0, 8, 0], [0, 9, 0], [0, 10, 0]],
    ];
    for (const arm of branches) {
        for (let i = 0; i < arm.length; i++) {
            const [bx, by, bz] = arm[i];
            const isTip = i >= arm.length - 2;
            const hex = isTip ? tip : i < 3 ? stem : mid;
            g.set(bx, by, bz, hex, isTip);
            if (!isTip && i < 4) {
                g.set(bx + (bx >= 0 ? 1 : -1) * 0, by, bz + 0, hex);
            }
            if (isTip && i === arm.length - 1) {
                // Rounded bulb tip
                g.set(bx + 1, by, bz, tip, true);
                g.set(bx, by + 1, bz, tip, true);
            }
        }
    }

    const V = 0.075;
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
 * Grand 3D voxel station exit archway with stepped arch curve & glowing cyan portal core.
 */
export function buildExitGateGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();
    const V = 0.14;

    for (let x = -18; x <= 18; x++) {
        const ax = Math.abs(x);
        const archInnerY = ax >= 12 ? 0 : Math.round(18 + Math.sqrt(Math.max(0, 1 - (ax / 12) ** 2)) * 8);
        const archOuterY = 30;

        for (let y = 0; y <= archOuterY; y++) {
            const isFrame = ax >= 12 || y >= archInnerY;
            if (isFrame) {
                const depth = ax >= 14 && ax <= 17 ? 2 : 1;
                for (let z = -depth; z <= depth; z++) {
                    if (y === archOuterY && Math.abs(z) === 2) continue;
                    const gold = ax === 12 || y === archInnerY || (ax <= 2 && y <= archInnerY + 2);
                    g.set(x, y, z, gold ? '#e2b657' : stoneTone(x, y, z, y <= 3));
                }
            } else {
                // Glowing cyan portal curtain inside the archway
                const dist = Math.hypot(x / 11, (y - 12) / 14);
                g.set(x, y, 0, dist < 0.55 ? '#c4fff9' : '#3ec6c0', true);
            }
        }
    }
    return g.build(V, V, V, 0, 0, 0);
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
 * Additive glow voxel layer for weapon crates: protruding crystal emblems,
 * equatorial conduit corners, and a floating arcane diamond crown above the lid.
 */
export function buildCrateGlowGeometry(tier: 0 | 1 | 2): VoxelGeometryData {
    const g = new VoxelGrid();
    const tierPalette: Record<0 | 1 | 2, { main: string; glow: string }> = {
        0: { main: '#4ec2ff', glow: '#d6f5ff' },
        1: { main: '#ffe159', glow: '#fff8cc' },
        2: { main: '#ff8c38', glow: '#ffe0b8' },
    };
    const tc = tierPalette[tier];
    const R = 7;

    for (const [nx, nz] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
        const cx = nx * (R + 1);
        const cz = nz * (R + 1);
        g.set(cx, 7, cz, tc.glow, true);
        g.set(cx, 6, cz, tc.main, true);
        g.set(cx, 8, cz, tc.main, true);
        if (nx === 0) {
            g.set(-1, 7, cz, tc.main, true);
            g.set(1, 7, cz, tc.main, true);
        } else {
            g.set(cx, 7, -1, tc.main, true);
            g.set(cx, 7, 1, tc.main, true);
        }
    }

    for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
            g.set(sx * 8, 7, sz * 6, tc.main, true);
            g.set(sx * 8, 8, sz * 6, tc.main, true);
            g.set(sx * 6, 7, sz * 8, tc.main, true);
            g.set(sx * 6, 8, sz * 8, tc.main, true);
        }
    }

    g.set(0, 15, 0, tc.glow, true);
    g.set(0, 17, 0, tc.main, true);
    g.set(0, 18, 0, tc.glow, true);
    g.set(-1, 18, 0, tc.main, true);
    g.set(1, 18, 0, tc.main, true);
    g.set(0, 18, -1, tc.main, true);
    g.set(0, 18, 1, tc.main, true);
    g.set(0, 19, 0, tc.main, true);
    if (tier >= 1) {
        g.set(0, 20, 0, tc.glow, true);
    }

    const V = 1.25 / 15;
    return g.build(V, V, V, 0, 0, 0);
}

/**
 * 3D voxel math gate arch with armored pillars, central hexagonal plaque,
 * and kind-specific shoulder silhouettes (horns, spikes, wings, hex crystals).
 * Width ~2.04m, height ~1.86m, grounded at minPos.y = 0.
 */
export function buildGateArchGeometry(kind: VoxelGateKind): VoxelGeometryData {
    const g = new VoxelGrid();
    const pal = GATE_PALETTE[kind];

    for (const side of [-1, 1]) {
        for (let y = 0; y <= 20; y++) {
            const isBase = y <= 2;
            const xMin = isBase ? 11 : 12;
            const xMax = isBase ? 17 : 15 + (y <= 6 ? 1 : 0);
            for (let dx = xMin; dx <= xMax; dx++) {
                const x = side * dx;
                for (let z = -2; z <= 2; z++) {
                    if (!isBase && Math.abs(z) === 2 && (dx === xMin || dx === xMax)) continue;
                    const plate = !isBase && y % 4 === 0 && dx === xMin;
                    const rivet = isBase && y === 1 && Math.abs(z) === 2 && dx === 14;
                    const hex = rivet
                        ? '#9ec2d4'
                        : plate
                            ? '#3d5b6e'
                            : dx === xMax || y === 0
                                ? '#12202b'
                                : (y + dx) % 3 === 0 ? '#2a4454' : '#1e3342';
                    g.set(x, y, z, hex);
                }
            }
        }
    }

    for (let x = -16; x <= 16; x++) {
        const ax = Math.abs(x);
        const yBot = ax <= 10 ? 19 : ax <= 12 ? 20 : 21;
        const yTop = ax <= 10 ? 28 : ax <= 13 ? 27 : 25;
        for (let y = yBot; y <= yTop; y++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && (y === yTop || y === yBot)) continue;
                const inPlaque = ax <= 9 && y >= 21 && y <= 26 && (ax <= 7 || (y >= 22 && y <= 25));
                if (inPlaque && Math.abs(z) <= 1) {
                    g.set(x, y, z, y === 26 ? pal.neon : pal.panel);
                } else if (inPlaque && Math.abs(z) === 2) {
                    continue;
                } else {
                    const bevel = y === yTop || y === yBot || ax >= 14;
                    g.set(x, y, z, bevel ? '#14232e' : '#294454');
                }
            }
        }
    }

    for (const side of [-1, 1]) {
        if (kind === 'add') {
            const pts: readonly (readonly [number, number])[] = [
                [15, 25], [16, 26], [17, 27], [17, 28], [18, 29], [18, 30], [18, 31],
            ];
            for (const [dx, y] of pts) {
                g.set(side * dx, y, 0, pal.ornament);
                g.set(side * dx, y, -1, pal.ornament);
            }
        } else if (kind === 'sub') {
            const spikes: readonly (readonly [number, number])[] = [
                [16, 23], [17, 24], [18, 25],
                [15, 25], [16, 27], [17, 28],
                [14, 26], [15, 28], [15, 30],
            ];
            for (const [dx, y] of spikes) {
                g.set(side * dx, y, 0, pal.ornament);
                g.set(side * dx, y, -1, pal.ornament);
            }
        } else if (kind === 'mul') {
            for (let dy = 0; dy <= 7; dy++) {
                const dx = 16 + Math.floor(dy / 3);
                g.set(side * dx, 22 + dy, 0, pal.ornament);
                g.set(side * dx, 22 + dy, -1, pal.ornament);
                if (dy <= 4) g.set(side * (dx + 1), 21 + dy, 0, '#1c3b66');
            }
        } else {
            for (const cy of [24, 29]) {
                for (let dx = 16; dx <= 18; dx++) {
                    for (let dy = -1; dy <= 1; dy++) {
                        if (dx === 18 && Math.abs(dy) === 1) continue;
                        g.set(side * dx, cy + dy, 0, pal.ornament);
                        if (dx === 17) g.set(side * dx, cy + dy, -1, pal.ornament);
                    }
                }
            }
        }
    }

    const V = 0.06;
    return g.build(V, V, V, 0, -0.5, 0, true);
}

/**
 * Additive glow conduit & crystal trim overlay for 3D voxel gates.
 * Offset slightly outside the solid gate arch so there is zero Z-fighting.
 */
export function buildGateGlowGeometry(kind: VoxelGateKind): VoxelGeometryData {
    const g = new VoxelGrid();
    const pal = GATE_PALETTE[kind];

    for (const side of [-1, 1]) {
        for (let y = 3; y <= 19; y++) {
            const hex = y % 4 === 0 ? pal.core : pal.neon;
            g.set(side * 14, y, -3, hex, true);
            g.set(side * 14, y, 3, hex, true);
        }
        g.set(side * 14, 2, -3, pal.core, true);
        g.set(side * 15, 2, -3, pal.neon, true);

        if (kind === 'add') {
            g.set(side * 18, 30, -2, pal.core, true);
            g.set(side * 18, 31, -1, pal.core, true);
            g.set(side * 17, 28, -2, pal.neon, true);
        } else if (kind === 'sub') {
            g.set(side * 18, 25, -2, pal.core, true);
            g.set(side * 17, 28, -2, pal.core, true);
            g.set(side * 15, 30, -2, pal.core, true);
        } else if (kind === 'mul') {
            for (let dy = 2; dy <= 7; dy += 2) {
                const dx = 16 + Math.floor(dy / 3);
                g.set(side * dx, 22 + dy, -2, dy >= 6 ? pal.core : pal.neon, true);
            }
        } else {
            g.set(side * 17, 24, -2, pal.core, true);
            g.set(side * 17, 29, -2, pal.core, true);
            g.set(side * 18, 24, -1, pal.neon, true);
            g.set(side * 18, 29, -1, pal.neon, true);
        }
    }

    for (let x = -10; x <= 10; x++) {
        const isEdge = Math.abs(x) >= 9;
        g.set(x, 28, -3, isEdge ? pal.core : pal.neon, true);
        g.set(x, 28, 3, isEdge ? pal.core : pal.neon, true);
        if (Math.abs(x) <= 8) {
            g.set(x, 20, -3, pal.neon, true);
            g.set(x, 20, 3, pal.neon, true);
        }
    }

    const V = 0.06;
    return g.build(V, V, V, 0, -0.5, 0, true);
}

