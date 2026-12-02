/**
 * Pure TypeScript fine-grained voxel mesh builders for the 3D subway combat scene.
 * Outputs Cocos-compatible IGeometry objects (positions, normals, uvs, colors, indices)
 * with hidden-face culling, per-face directional lighting, and corner Ambient Occlusion.
 * No Cocos runtime imports so Node unit tests can verify every mesh directly.
 */

export type VoxelGeometryData = {
    positions: number[];
    normals: number[];
    uvs: number[];
    colors: number[];
    indices: number[];
    minPos: { x: number; y: number; z: number };
    maxPos: { x: number; y: number; z: number };
    voxelCount: number;
    faceCount: number;
};

type VoxelCell = {
    r: number;
    g: number;
    b: number;
    emissive: boolean;
};

type FaceDef = {
    nx: number;
    ny: number;
    nz: number;
    shade: number;
    /** 4 corner offsets in unit cube [-0.5, +0.5], ordered CCW when viewed from outside. */
    corners: readonly [
        readonly [number, number, number],
        readonly [number, number, number],
        readonly [number, number, number],
        readonly [number, number, number],
    ];
    /** Tangent axes (u, v) for checking the 3 AO neighbors in the outside plane. */
    uAxis: readonly [number, number, number];
    vAxis: readonly [number, number, number];
    /** Corner signs along (uAxis, vAxis) for corners 0..3. */
    uvSigns: readonly [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]];
};

const FACES: readonly FaceDef[] = [
    {
        // +Y (top)
        nx: 0, ny: 1, nz: 0, shade: 1.0,
        corners: [[-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5], [-0.5, 0.5, -0.5]],
        uAxis: [1, 0, 0], vAxis: [0, 0, 1],
        uvSigns: [[-1, 1], [1, 1], [1, -1], [-1, -1]],
    },
    {
        // -Y (bottom)
        nx: 0, ny: -1, nz: 0, shade: 0.56,
        corners: [[-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5], [-0.5, -0.5, 0.5]],
        uAxis: [1, 0, 0], vAxis: [0, 0, 1],
        uvSigns: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
    },
    {
        // +Z (far / away from camera)
        nx: 0, ny: 0, nz: 1, shade: 0.72,
        corners: [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]],
        uAxis: [1, 0, 0], vAxis: [0, 1, 0],
        uvSigns: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
    },
    {
        // -Z (facing camera)
        nx: 0, ny: 0, nz: -1, shade: 0.94,
        corners: [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]],
        uAxis: [1, 0, 0], vAxis: [0, 1, 0],
        uvSigns: [[1, -1], [-1, -1], [-1, 1], [1, 1]],
    },
    {
        // +X
        nx: 1, ny: 0, nz: 0, shade: 0.84,
        corners: [[0.5, -0.5, 0.5], [0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5]],
        uAxis: [0, 0, 1], vAxis: [0, 1, 0],
        uvSigns: [[1, -1], [-1, -1], [-1, 1], [1, 1]],
    },
    {
        // -X
        nx: -1, ny: 0, nz: 0, shade: 0.78,
        corners: [[-0.5, -0.5, -0.5], [-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5]],
        uAxis: [0, 0, 1], vAxis: [0, 1, 0],
        uvSigns: [[-1, -1], [1, -1], [1, 1], [-1, 1]],
    },
];

const AO_CURVE = [0.54, 0.72, 0.86, 1.0] as const;

function packCoord(x: number, y: number, z: number): number {
    return (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
}

function parseHex(hex: string): readonly [number, number, number] {
    const clean = hex.startsWith('#') ? hex.slice(1) : hex;
    return [
        parseInt(clean.slice(0, 2), 16) / 255,
        parseInt(clean.slice(2, 4), 16) / 255,
        parseInt(clean.slice(4, 6), 16) / 255,
    ] as const;
}

function hashInt(x: number, y: number, z: number): number {
    let n = (x * 374761393 + y * 668265263 + z * 2147483647) ^ 0x5bf03635;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

export class VoxelGrid {
    private cells = new Map<number, VoxelCell>();
    private coords = new Map<number, readonly [number, number, number]>();
    private paletteCache = new Map<string, readonly [number, number, number]>();

    set(x: number, y: number, z: number, hex: string, emissive = false) {
        const ix = Math.round(x);
        const iy = Math.round(y);
        const iz = Math.round(z);
        const key = packCoord(ix, iy, iz);
        let rgb = this.paletteCache.get(hex);
        if (!rgb) {
            rgb = parseHex(hex);
            this.paletteCache.set(hex, rgb);
        }
        this.cells.set(key, { r: rgb[0], g: rgb[1], b: rgb[2], emissive });
        this.coords.set(key, [ix, iy, iz]);
    }

    del(x: number, y: number, z: number) {
        const key = packCoord(Math.round(x), Math.round(y), Math.round(z));
        this.cells.delete(key);
        this.coords.delete(key);
    }

    has(x: number, y: number, z: number): boolean {
        return this.cells.has(packCoord(x, y, z));
    }

    fillBox(
        x0: number, y0: number, z0: number,
        x1: number, y1: number, z1: number,
        colorFn: string | ((x: number, y: number, z: number) => string | null),
        emissive = false,
    ) {
        const minX = Math.min(x0, x1);
        const maxX = Math.max(x0, x1);
        const minY = Math.min(y0, y1);
        const maxY = Math.max(y0, y1);
        const minZ = Math.min(z0, z1);
        const maxZ = Math.max(z0, z1);
        for (let x = minX; x <= maxX; x++) {
            for (let y = minY; y <= maxY; y++) {
                for (let z = minZ; z <= maxZ; z++) {
                    const hex = typeof colorFn === 'string' ? colorFn : colorFn(x, y, z);
                    if (hex) this.set(x, y, z, hex, emissive);
                }
            }
        }
    }

    build(
        vx: number,
        vy = vx,
        vz = vx,
        originX = 0,
        originY = 0,
        originZ = 0,
        symmetricZShade = false,
    ): VoxelGeometryData {
        const positions: number[] = [];
        const normals: number[] = [];
        const uvs: number[] = [];
        const colors: number[] = [];
        const indices: number[] = [];

        let minX = Number.POSITIVE_INFINITY;
        let minY = Number.POSITIVE_INFINITY;
        let minZ = Number.POSITIVE_INFINITY;
        let maxX = Number.NEGATIVE_INFINITY;
        let maxY = Number.NEGATIVE_INFINITY;
        let maxZ = Number.NEGATIVE_INFINITY;
        let faceCount = 0;

        for (const [key, cell] of this.cells) {
            const [ix, iy, iz] = this.coords.get(key)!;
            const cx = (ix - originX) * vx;
            const cy = (iy - originY) * vy;
            const cz = (iz - originZ) * vz;

            for (const f of FACES) {
                if (this.has(ix + f.nx, iy + f.ny, iz + f.nz)) continue;

                const baseVert = positions.length / 3;
                const aoVals: number[] = [3, 3, 3, 3];
                const faceShade = symmetricZShade && f.nz > 0 ? 0.90 : f.shade;
                const shade = cell.emissive ? 1.0 : faceShade;

                for (let c = 0; c < 4; c++) {
                    const corner = f.corners[c];
                    const px = cx + corner[0] * vx;
                    const py = cy + corner[1] * vy;
                    const pz = cz + corner[2] * vz;
                    positions.push(px, py, pz);
                    normals.push(f.nx, f.ny, f.nz);
                    uvs.push(c === 1 || c === 2 ? 1 : 0, c >= 2 ? 1 : 0);

                    if (px < minX) minX = px;
                    if (py < minY) minY = py;
                    if (pz < minZ) minZ = pz;
                    if (px > maxX) maxX = px;
                    if (py > maxY) maxY = py;
                    if (pz > maxZ) maxZ = pz;

                    let ao = 1.0;
                    if (!cell.emissive) {
                        const [su, sv] = f.uvSigns[c];
                        const bx = ix + f.nx;
                        const by = iy + f.ny;
                        const bz = iz + f.nz;
                        const s1 = this.has(bx + f.uAxis[0] * su, by + f.uAxis[1] * su, bz + f.uAxis[2] * su) ? 1 : 0;
                        const s2 = this.has(bx + f.vAxis[0] * sv, by + f.vAxis[1] * sv, bz + f.vAxis[2] * sv) ? 1 : 0;
                        const cn = this.has(
                            bx + f.uAxis[0] * su + f.vAxis[0] * sv,
                            by + f.uAxis[1] * su + f.vAxis[1] * sv,
                            bz + f.uAxis[2] * su + f.vAxis[2] * sv,
                        ) ? 1 : 0;
                        const level = s1 && s2 ? 0 : 3 - (s1 + s2 + cn);
                        aoVals[c] = level;
                        ao = AO_CURVE[level];
                    }

                    const light = shade * ao;
                    colors.push(
                        Math.min(1, cell.r * light),
                        Math.min(1, cell.g * light),
                        Math.min(1, cell.b * light),
                        1,
                    );
                }

                // Flip diagonal when opposite corners differ in AO to avoid crease artifacts.
                if (aoVals[0] + aoVals[2] > aoVals[1] + aoVals[3]) {
                    indices.push(baseVert, baseVert + 1, baseVert + 2, baseVert, baseVert + 2, baseVert + 3);
                } else {
                    indices.push(baseVert + 1, baseVert + 2, baseVert + 3, baseVert + 1, baseVert + 3, baseVert);
                }
                faceCount++;
            }
        }

        if (positions.length === 0) {
            minX = minY = minZ = 0;
            maxX = maxY = maxZ = 0;
        }

        return {
            positions,
            normals,
            uvs,
            colors,
            indices,
            minPos: { x: minX, y: minY, z: minZ },
            maxPos: { x: maxX, y: maxY, z: maxZ },
            voxelCount: this.cells.size,
            faceCount,
        };
    }
}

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
                    g.set(cx + dx, y, cz + dz, y === 7 ? '#3d6982' : stoneTone(cx + dx, y, cz + dz, y <= 4));
                }
            }
        }

        // Chamfered & fluted stone column shaft (y = 8..25)
        for (let y = 8; y <= 25; y++) {
            const isCollar = y === 12 || y === 13 || y === 21 || y === 22;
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
                        g.set(cx + dx, y, cz + dz, stoneTone(cx + dx, y, cz + dz));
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
                    hex = stoneTone(ix, y, dz, y >= 34);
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
            const brickU = (z + stagger) % 6;
            const brickV = y % 4;
            const isMortar = brickU === 0 || brickV === 0;
            const protrude = !isMortar && hashInt(course, Math.floor((z + stagger) / 6), 7) > 0.55;

            g.set(1, y, z, stoneTone(z, y, 1, isMortar));
            if (protrude) {
                g.set(0, y, z, stoneTone(z, y, 0, false));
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
        for (let dx = 0; dx <= 16; dx++) {
            const yBase = dx < 4 ? 32 : dx < 9 ? 34 : 35;
            const yFloor = isRib ? Math.max(31, yBase - 1) : yBase;
            for (let y = yFloor; y <= 36; y++) {
                g.set(-dx, y, z, stoneTone(-dx, y, z, !isRib));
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

function fillEllipsoid(
    g: VoxelGrid,
    cx: number,
    cy: number,
    cz: number,
    rx: number,
    ry: number,
    rz: number,
    colorFn: (x: number, y: number, z: number, nx: number, ny: number, nz: number, r2: number) => string | null,
    emissive = false,
) {
    const x0 = Math.floor(cx - rx);
    const x1 = Math.ceil(cx + rx);
    const y0 = Math.floor(cy - ry);
    const y1 = Math.ceil(cy + ry);
    const z0 = Math.floor(cz - rz);
    const z1 = Math.ceil(cz + rz);
    for (let x = x0; x <= x1; x++) {
        const nx = (x - cx) / rx;
        for (let y = y0; y <= y1; y++) {
            const ny = (y - cy) / ry;
            for (let z = z0; z <= z1; z++) {
                const nz = (z - cz) / rz;
                const r2 = nx * nx + ny * ny + nz * nz;
                if (r2 > 1.0) continue;
                const hex = colorFn(x, y, z, nx, ny, nz, r2);
                if (hex) g.set(x, y, z, hex, emissive);
            }
        }
    }
}

/**
 * 3D voxel mascot hero 大肥鱼 (DeepSeek chibi girl):
 * tilted "IV" mini top hat with white roses, large curved ahoge, indigo-to-cyan wavy hair,
 * white/navy fin-ears with bright blue bows & gold pearls, navy capelet dress with fur trim & gold buttons.
 * Front faces -Z (screen-left = +X, screen-right = -X), grounded at minPos.y = 0.
 */
export function buildFishGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Dark navy boots & short leg peeks (y = 0..4)
    for (const side of [-1, 1]) {
        const bx = side * 2;
        for (let y = 0; y <= 3; y++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (let z = -3; z <= 1; z++) {
                    if (y === 3 && z === -3) continue;
                    if (Math.abs(dx) === 1 && (z === -3 || z === 1) && y >= 1) continue;
                    if (y === 0) g.set(bx + dx, y, z, '#121836');
                    else if (y <= 2) g.set(bx + dx, y, z, z === -3 ? '#263470' : '#1b2452');
                    else g.set(bx + dx, y, z, '#24316b');
                }
            }
        }
        // Gold boot side button & leg peek
        g.set(side * 3, 2, -1, '#ffd452');
        g.set(bx, 4, -1, '#ffe2d4');
        g.set(bx, 4, 0, '#ffe2d4');
    }

    // 2. Flared bell skirt, white apron, gold buttons & fur hem (y = 4..9)
    for (let y = 4; y <= 9; y++) {
        const t = (y - 4) / 5;
        const rx = 6.2 - t * 2.1;
        const rz = 4.9 - t * 1.5;
        for (let x = -6; x <= 6; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const ax = Math.abs(x);
                if (y === 4 || (y === 5 && r2 > 0.72)) {
                    g.set(x, y, z, z > 1 ? '#d7e2f7' : '#f4f7ff');
                } else if (y === 9) {
                    const front = z < 0 && r2 > 0.55;
                    g.set(x, y, z, front && ax <= 1 ? '#ffd452' : '#13193b');
                } else if (z < 0 && ax <= 2) {
                    g.set(x, y, z, '#f7faff');
                } else {
                    g.set(x, y, z, (x + y) % 3 === 0 ? '#233069' : '#1b2454');
                }
            }
        }
        // Surface gold studs & gold skirt embroidery on front/back
        if (y === 6 || y === 8) {
            for (const bx of [-1, 1]) {
                for (let z = -5; z <= -1; z++) {
                    if (g.has(bx, y, z)) {
                        g.set(bx, y, z, '#ffd452');
                        break;
                    }
                }
            }
        }
        if (y === 5 || y === 6) {
            for (const bx of [-4, 4]) {
                for (let z = -5; z <= -1; z++) {
                    if (g.has(bx, y, z)) {
                        if ((y === 5 && Math.abs(bx) === 4) || y === 6) g.set(bx, y, z, '#eab949');
                        break;
                    }
                }
            }
        }
    }

    // 3. Navy capelet, white fur trim, gold shoulder scrolls, cuffs & chest bow (y = 9..13)
    for (let y = 9; y <= 13; y++) {
        const t = (y - 9) / 4;
        const rx = 5.9 - t * 2.4;
        const rz = 4.6 - t * 1.5;
        for (let x = -6; x <= 6; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                if (y === 9 && r2 > 0.62) {
                    g.set(x, y, z, z > 1 ? '#d7e2f7' : '#f4f7ff');
                } else if (y === 13) {
                    g.set(x, y, z, z > 1 ? '#dce6fa' : '#f7f9ff');
                } else if (y >= 10) {
                    g.set(x, y, z, '#1e295c');
                }
            }
        }
    }
    // Gold capelet embroidery & shoulder accents (front + back)
    for (const sx of [-4, -3, 3, 4]) {
        g.set(sx, 11, -3, '#f2c44d');
        g.set(sx, 11, 3, '#f2c44d');
    }
    // Cute peeking hands & fur cuffs
    for (const side of [-1, 1]) {
        g.set(side * 6, 9, -1, '#f4f7ff');
        g.set(side * 6, 9, 0, '#f4f7ff');
        g.set(side * 6, 8, -1, '#ffe4d6');
        g.set(side * 6, 9, -2, '#ffd452');
    }
    // Chest bow & pearl brooch
    for (const bx of [-2, -1, 1, 2]) {
        g.set(bx, 12, -4, '#161e45');
        g.set(bx, 11, -4, '#161e45');
    }
    g.set(0, 12, -5, '#fff6cc');
    g.set(0, 11, -4, '#ffd452');

    // 4. Chibi head & crisp front face (y = 14..26)
    fillEllipsoid(g, 0, 20, 0, 6.8, 5.8, 5.8, (x, y, z) => {
        if (z <= -2 && Math.abs(x) <= 5 && y >= 15 && y <= 22) return '#ffe5d6';
        return '#253370';
    });

    // Flatten eye/cheek plane at z = -5 so anime eyes & blush render crisply without stair-stepping
    for (let x = -4; x <= 4; x++) {
        for (let y = 16; y <= 20; y++) {
            g.set(x, y, -5, '#ffe5d6');
            g.del(x, y, -6);
        }
    }
    // Blush & tiny smile
    g.set(4, 16, -5, '#ffb4ac');
    g.set(-4, 16, -5, '#ffb4ac');
    g.set(0, 16, -5, '#b36266');

    // Big sparkling sapphire-blue eyes (|x| = 2..4, y = 17..20)
    // Both eyes share top-left (+X) specular sparkle like anime cel-shading
    for (const side of [-1, 1]) {
        for (let dx = 2; dx <= 4; dx++) g.set(side * dx, 20, -5, '#14172b');
        g.set(side * 5, 20, -4, '#14172b');

        const specX = side > 0 ? 3 : -2;
        for (let dx = 2; dx <= 4; dx++) {
            const x = side * dx;
            g.set(x, 19, -5, x === specX ? '#ffffff' : '#132766');
            g.set(x, 18, -5, dx === 3 ? '#1842a8' : '#1d56c4');
            g.set(x, 17, -5, dx === 3 ? '#5cd4ff' : '#2ea6ff');
        }
    }

    // 5. Crown hair, protruding bangs & cyan side-cheek curls
    fillEllipsoid(g, 0, 21, 0.4, 7.6, 5.9, 6.2, (x, y, z) => {
        if (z < -1 && y < 22 && Math.abs(x) <= 5) return null; // leave face open
        if (y >= 23 && y <= 24 && z <= 2 && Math.abs(x) <= 5) return '#3c55bd';
        return (x + z) % 3 === 0 ? '#2e418f' : '#253370';
    });

    // Side temple hair smoothing the transition from bangs to cheek locks
    for (const side of [-1, 1]) {
        for (let y = 16; y <= 21; y++) {
            g.set(side * 6, y, -3, '#263575');
            g.set(side * 6, y, -2, '#253370');
            if (y >= 19) g.set(side * 5, y, -5, '#263575');
        }
    }

    // Front bangs & center forelock (z = -6)
    for (let x = -5; x <= 5; x++) {
        const ax = Math.abs(x);
        const minBangY = ax === 0 ? 19 : ax === 1 ? 20 : ax <= 4 ? 21 : 17;
        for (let y = minBangY; y <= 24; y++) {
            g.set(x, y, -6, y === 23 ? '#3c55bd' : '#263678');
        }
    }
    // Iconic electric-cyan inner cheek hair locks (y = 12..17)
    for (const side of [-1, 1]) {
        g.set(side * 5, 17, -5, '#2466cc');
        g.set(side * 5, 16, -5, '#207be0');
        g.set(side * 5, 15, -5, '#2699ff');
        g.set(side * 5, 14, -5, '#38b6ff');
        g.set(side * 4, 13, -5, '#4bc7ff');
        g.set(side * 5, 13, -4, '#38b6ff');
    }

    // 6. Lush cascading wavy back & side hair (y = 5..21, z = 0..+8)
    for (let y = 5; y <= 21; y++) {
        const t = (21 - y) / 16;
        const rx = Math.round(7.4 + Math.sin(t * Math.PI * 0.75) * 2.2);
        const minZ = y >= 15 ? 0 : 2;
        const baseMaxZ = 6 + Math.round(Math.sin(t * Math.PI) * 1.4);
        const hairColor = y >= 16
            ? '#263575'
            : y >= 11
                ? '#2154b8'
                : y >= 8
                    ? '#1c80f0'
                    : '#3bb8ff';

        for (let x = -rx; x <= rx; x++) {
            const ax = Math.abs(x);
            if (y === 5 && (ax === 2 || ax === 3 || ax === 6 || ax >= 8)) continue;
            if (y === 6 && (ax === 3 || ax >= 9)) continue;
            const waveZ = Math.round(Math.cos(x * 0.7 + y * 0.35) * 0.8);
            const maxZ = Math.min(8, baseMaxZ + waveZ);
            for (let z = minZ; z <= maxZ; z++) {
                if (z < 3 && ax < 6 && y < 14) continue;
                const edgeBright = (z === maxZ || ax >= rx - 1) && y < 11 ? '#4dc8ff' : hairColor;
                g.set(x, y, z, edgeBright);
            }
        }
    }

    // Side ponytail sweeping out on screen-right (-X) with flared cyan tips
    fillEllipsoid(g, -9.5, 19, 3, 2.7, 3.8, 2.5, (_x, y) => {
        if (y <= 16) return '#2ca8ff';
        if (y <= 18) return '#2068d4';
        return '#2a3c85';
    });
    g.set(-12, 18, 3, '#2ca8ff');
    g.set(-12, 17, 3, '#3ec0ff');
    g.set(-13, 16, 3, '#54cfff');
    g.set(-11, 15, 4, '#4dc8ff');

    // 7. Side fin-ears & pinched 3D bright blue bows with gold pearls (x = ±7..±12, y = 17..21)
    for (const side of [-1, 1]) {
        for (let dx = 7; dx <= 12; dx++) {
            const x = side * dx;
            const topY = dx <= 9 ? 19 : 18;
            const botY = dx <= 9 ? 18 : 17;
            for (let z = -1; z <= 1; z++) {
                if (dx >= 11 && z !== 0) continue;
                g.set(x, topY, z, '#1a2352');
                g.set(x, botY, z, '#f2f6ff');
            }
        }
        // Pinched butterfly bow on top of fin-ear
        for (let dx = 7; dx <= 10; dx++) {
            const x = side * dx;
            const isKnot = dx === 8;
            const zSpan = isKnot ? 1 : 1;
            for (let z = -zSpan; z <= zSpan; z++) {
                if (isKnot && z === 0) continue;
                g.set(x, 20, z, isKnot ? '#ffd452' : '#1a76f0');
                if (!isKnot) g.set(x, 21, z, dx === 9 ? '#38a3ff' : '#2486f5');
            }
        }
        g.set(side * 8, 20, 0, '#1a76f0');
        g.set(side * 8, 20, -1, '#ffd452');
        g.set(side * 8, 20, 1, '#ffd452');
    }

    // 8. Large iconic curved ahoge curving up & screen-left (+X) (y = 26..33)
    const ahogePts: readonly (readonly [number, number])[] = [
        [0, 26], [0, 27], [1, 28], [1, 29], [2, 30], [2, 31],
        [3, 32], [4, 32], [5, 32], [6, 32], [7, 31], [7, 30], [7, 29], [6, 28],
    ];
    for (let i = 0; i < ahogePts.length; i++) {
        const [ax, ay] = ahogePts[i];
        const tone = i >= 6 && i <= 10 ? '#354aa3' : '#24326e';
        g.set(ax, ay, 0, tone);
        if (i < 11) g.set(ax, ay, 1, tone);
        if (i >= 2 && i <= 8) g.set(ax, ay - 1, 0, '#1e2a5c');
    }

    // 9. Tilted mini top hat ("IV" + gold band + white lace brim + white roses) on screen-right (-X)
    const hx = -4;
    const hz = -1;
    // White scalloped lace brim (y = 26)
    for (let dx = -3; dx <= 3; dx++) {
        for (let dz = -3; dz <= 3; dz++) {
            if (Math.abs(dx) + Math.abs(dz) > 4) continue;
            g.set(hx + dx, 26, hz + dz, '#f4f7ff');
        }
    }
    // Hat cylinder: gold band (y = 27) + taller navy crown (y = 28..31)
    for (let y = 27; y <= 31; y++) {
        for (let dx = -2; dx <= 2; dx++) {
            for (let dz = -2; dz <= 2; dz++) {
                if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
                g.set(hx + dx, y, hz + dz, y === 27 ? '#f2c44d' : y === 31 ? '#2b3978' : '#1b234d');
            }
        }
    }
    // Crisp gold "IV" emblem on hat front (y = 29..30) & gold clasp on back
    g.set(hx + 1, 30, hz - 2, '#ffe278');
    g.set(hx + 1, 29, hz - 2, '#ffe278');
    g.set(hx, 29, hz - 2, '#ffe278');
    g.set(hx - 1, 30, hz - 2, '#ffe278');
    g.set(hx, 29, hz + 2, '#ffe278');
    // White roses & olive leaves tucked on the outer brim (y = 26..27) so "IV" stays legible
    g.set(hx - 2, 26, hz - 3, '#8fa848');
    g.set(hx - 1, 27, hz - 3, '#ffffff');
    g.set(hx, 26, hz - 3, '#ffffff');
    g.set(hx + 1, 27, hz - 3, '#eef3ff');
    g.set(hx + 2, 26, hz - 3, '#8fa848');

    const V = 0.044;
    return g.build(V, V, V, 0, -0.5, 0, true);
}


/**
 * 3D voxel enemy 飞飞鼠 (Faker pear-shaped rodent):
 * charcoal flat cap with top button, round ears, big wide eyes in 3D dark glasses,
 * cream snout with mustache & two buck teeth, cream belly with chest spot, and curled fluffy tail.
 * Front faces -Z, grounded at minPos.y = 0.
 */
export function buildSquirrelGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Plump rodent feet (y = 0..1)
    for (const side of [-1, 1]) {
        const fx = side * 4;
        for (let dx = -1; dx <= 1; dx++) {
            for (let z = -4; z <= 1; z++) {
                if (Math.abs(dx) === 1 && (z === -4 || z === 1)) continue;
                g.set(fx + dx, 0, z, '#6e6866');
                g.set(fx + dx, 1, z, '#a89e97');
            }
        }
    }

    // 2. Plump pear body & cream belly with dark oval chest spot (y = 2..15)
    for (let y = 2; y <= 15; y++) {
        const t = (y - 2) / 13;
        // Distinct plump pear-shaped hips (widest at y = 5..8, narrowing cleanly to neck)
        const bulge = Math.sin(Math.min(1, t * 1.18) * Math.PI * 0.72);
        const rx = 5.2 + bulge * 3.1;
        const rz = 4.4 + bulge * 2.6;

        for (let x = -9; x <= 9; x++) {
            for (let z = -7; z <= 7; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const ax = Math.abs(x);
                const bellyHalfW = y <= 9 ? 4.8 : Math.max(2.3, 4.8 - (y - 9) * 0.52);
                const isBelly = z < -1 && ax <= bellyHalfW && y >= 3 && y <= 13;
                if (isBelly) {
                    g.set(x, y, z, r2 > 0.78 ? '#e2d2c4' : '#f5e6d8');
                } else {
                    g.set(x, y, z, z > 3 ? '#666260' : (x + y) % 3 === 0 ? '#7d7976' : '#8a8582');
                }
            }
        }
        // Signature charcoal oval chest spot on front belly (y = 10..11)
        if (y === 10 || y === 11) {
            for (let x = -2; x <= 2; x++) {
                if (y === 11 && Math.abs(x) === 2) continue;
                for (let z = -7; z <= -2; z++) {
                    if (g.has(x, y, z)) {
                        g.set(x, y, z, '#5e5857');
                        break;
                    }
                }
            }
        }
    }

    // 3. Short chubby arms hanging on sides (y = 6..12, x = ±8..±10)
    for (const side of [-1, 1]) {
        for (let y = 6; y <= 12; y++) {
            const outX = y >= 10 ? 7 : 8;
            const maxDx = y === 6 ? 1 : 2;
            for (let dx = 0; dx < maxDx; dx++) {
                for (let z = -2; z <= 1; z++) {
                    if (y === 6 && z === 1) continue;
                    g.set(side * (outX + dx), y, z, y <= 7 ? '#a89e97' : '#827e7b');
                }
            }
        }
    }

    // 4. Round head, cream cheek mask, snout, mustache, buck teeth & round glasses (y = 14..22)
    fillEllipsoid(g, 0, 18.5, 0, 6.0, 4.8, 5.4, (x, y, z) => {
        if (z <= -3 && Math.abs(x) <= 4 && y >= 14 && y <= 21) return '#f5e6d8';
        if (z <= -3 && Math.abs(x) >= 4 && Math.abs(x) <= 5 && y >= 15 && y <= 17) return '#a89e97';
        return z > 3 ? '#666260' : '#878380';
    });

    // Flatten eye plane at z = -5 for clean eyes & 3D round glasses
    for (let x = -4; x <= 4; x++) {
        for (let y = 18; y <= 21; y++) {
            g.set(x, y, -5, '#f5e6d8');
        }
    }

    // Protruding cream snout & open mouth (y = 13..18, z = -6)
    for (let x = -2; x <= 2; x++) {
        for (let y = 13; y <= 18; y++) {
            if (Math.abs(x) === 2 && (y === 13 || y === 14 || y === 18)) continue;
            g.set(x, y, -6, '#f5e6d8');
        }
    }
    // Wide grey nose (y = 17..18, z = -7)
    for (let x = -1; x <= 1; x++) {
        g.set(x, 18, -7, '#6b6665');
        g.set(x, 17, -7, Math.abs(x) === 1 ? '#3d3938' : '#7a7473');
    }
    // Handlebar mustache
    g.set(-3, 15, -6, '#575150');
    g.set(-2, 16, -7, '#575150');
    g.set(-1, 16, -7, '#575150');
    g.set(1, 16, -7, '#575150');
    g.set(2, 16, -7, '#575150');
    g.set(3, 15, -6, '#575150');
    // Open mouth tucked cleanly inside muzzle with pink tongue & two white buck teeth
    g.set(-1, 15, -6, '#ffffff');
    g.set(0, 15, -6, '#4a2b2e');
    g.set(1, 15, -6, '#ffffff');
    g.set(-1, 14, -6, '#4f2d30');
    g.set(0, 14, -6, '#d1777c');
    g.set(1, 14, -6, '#4f2d30');
    g.set(0, 13, -6, '#876062');

    // Big wide eyes & chamfered 3D round glasses frames
    for (const side of [-1, 1]) {
        g.set(side * 2, 19, -5, '#ffffff');
        g.set(side * 3, 19, -5, '#ffffff');
        g.set(side * 2, 20, -5, '#ffffff');
        g.set(side * 3, 20, -5, '#ffffff');
        // Centered crisp pupil
        g.set(side * 2, 19, -5, '#19171a');

        // Chamfered round glasses rim at z = -6
        g.set(side * 2, 21, -6, '#24201e');
        g.set(side * 3, 21, -6, '#24201e');
        g.set(side * 4, 20, -6, '#24201e');
        g.set(side * 4, 19, -6, '#24201e');
        g.set(side * 2, 18, -6, '#24201e');
        g.set(side * 3, 18, -6, '#24201e');
        g.set(side * 1, 19, -6, '#24201e');
        // Temple arms along head sides
        for (let z = -4; z <= -1; z++) g.set(side * 6, 20, z, '#24201e');
    }
    g.set(0, 20, -6, '#24201e'); // glasses bridge
    g.set(-1, 20, -6, '#24201e');
    g.set(1, 20, -6, '#24201e');

    // 5. Round rodent ears peeking above cap (y = 24..27)
    for (const side of [-1, 1]) {
        const ex = side * 4;
        for (let dx = -1; dx <= 1; dx++) {
            for (let y = 24; y <= 27; y++) {
                if (Math.abs(dx) === 1 && y === 27) continue;
                g.set(ex + dx, y, 1, '#5e5a58');
                if (dx === 0 && (y === 25 || y === 26)) {
                    g.set(ex + dx, y, 0, '#f5e6d8');
                } else {
                    g.set(ex + dx, y, 0, '#7a7673');
                }
            }
        }
    }

    // 6. Charcoal flat cap / beret + visor + top button (y = 22..26)
    for (let y = 22; y <= 25; y++) {
        const rx = y === 25 ? 4.8 : y === 24 ? 6.2 : 6.9;
        const rz = y === 25 ? 4.4 : y === 24 ? 5.6 : 6.2;
        for (let x = -7; x <= 7; x++) {
            for (let z = -6; z <= 6; z++) {
                if ((x / rx) ** 2 + (z / rz) ** 2 > 1.0) continue;
                g.set(x, y, z, y === 25 ? '#353438' : '#29282c');
            }
        }
    }
    // Protruding flat-cap front visor & top button
    for (let x = -5; x <= 5; x++) {
        g.set(x, 22, -6, '#1c1b1f');
        if (Math.abs(x) <= 3) g.set(x, 22, -7, '#18171a');
    }
    g.set(0, 26, 0, '#19181c');

    // 7. Fluffy curled rodent tail on back (+Z, y = 4..14)
    const tailSpine: readonly (readonly [number, number, number])[] = [
        [4, 5, 1], [5, 6, 1], [7, 7, 2], [9, 8, 2], [11, 8, 2], [13, 8, 2], [14, 7, 2],
    ];
    for (const [ty, tz, rad] of tailSpine) {
        fillEllipsoid(g, 0, ty, tz, rad, 1.5, 1.5, (_x, y, z) => (
            y > ty && z < tz ? '#9e9894' : '#7c7774'
        ));
    }

    const V = 0.044;
    return g.build(V, V, V, 0, -0.5, 0, true);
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

type EyePalette = {
    brow: string;
    top: string;
    mid: string;
    bot: string;
    hi: string;
};

/** Shared chibi head, flat anime face plane, blush, smile & sparkling eyes (y = 14..26). */
function sculptChibiHead(
    g: VoxelGrid,
    baseHair: string,
    leftEye: EyePalette,
    rightEye: EyePalette = leftEye,
    skin = '#ffe5d6',
    blush = '#ffb4ac',
) {
    fillEllipsoid(g, 0, 20, 0, 6.8, 5.8, 5.8, (x, y, z) => {
        if (z <= -2 && Math.abs(x) <= 5 && y >= 15 && y <= 22) return skin;
        return baseHair;
    });
    for (let x = -4; x <= 4; x++) {
        for (let y = 16; y <= 20; y++) {
            g.set(x, y, -5, skin);
            g.del(x, y, -6);
        }
    }
    g.set(4, 16, -5, blush);
    g.set(-4, 16, -5, blush);
    g.set(0, 16, -5, '#b36266');

    for (const side of [-1, 1]) {
        const pal = side > 0 ? leftEye : rightEye;
        for (let dx = 2; dx <= 4; dx++) g.set(side * dx, 20, -5, pal.brow);
        g.set(side * 5, 20, -4, pal.brow);
        const specX = side > 0 ? 3 : -2;
        for (let dx = 2; dx <= 4; dx++) {
            const x = side * dx;
            g.set(x, 19, -5, x === specX ? '#ffffff' : pal.top);
            g.set(x, 18, -5, dx === 3 ? pal.mid : pal.top);
            g.set(x, 17, -5, dx === 3 ? pal.hi : pal.bot);
        }
    }
}

/**
 * 3D voxel mascot hero 银鳞龙:
 * silver-white wavy hair with lavender sheen, curved dragon horns, elf ears, violet eyes,
 * white & silver layered ceremonial dress, curled dragon tail, and hovering pale-blue mini spirit.
 * Front faces -Z, grounded at minPos.y = 0.
 */
export function buildDragonGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Silver-white shoes & legs (y = 0..4)
    for (const side of [-1, 1]) {
        const bx = side * 2;
        for (let y = 0; y <= 3; y++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (let z = -3; z <= 1; z++) {
                    if (y === 3 && z === -3) continue;
                    if (Math.abs(dx) === 1 && (z === -3 || z === 1) && y >= 1) continue;
                    g.set(bx + dx, y, z, y === 0 ? '#696682' : y <= 2 ? '#c5c2db' : '#eceaf7');
                }
            }
        }
        g.set(bx, 4, -1, '#ffe4d6');
        g.set(bx, 4, 0, '#ffe4d6');
    }

    // 2. Layered silver-white & lavender gown with front leg slit (y = 4..13)
    for (let y = 4; y <= 9; y++) {
        const t = (y - 4) / 5;
        const rx = 6.2 - t * 2.2;
        const rz = 4.8 - t * 1.5;
        for (let x = -6; x <= 6; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                if (z < -1 && x >= 1 && x <= 2 && y <= 6) {
                    g.set(x, y, z, '#ffe4d6');
                } else if (y === 4 || (y === 5 && r2 > 0.72)) {
                    g.set(x, y, z, '#f7f7ff');
                } else if (y === 9) {
                    g.set(x, y, z, Math.abs(x) <= 1 && z < 0 ? '#b7a8e8' : '#7b7899');
                } else {
                    g.set(x, y, z, (x + y) % 3 === 0 ? '#d8d5eb' : '#edeaf7');
                }
            }
        }
    }
    for (let y = 10; y <= 13; y++) {
        const t = (y - 10) / 3;
        const rx = 5.4 - t * 1.9;
        const rz = 4.1 - t * 1.2;
        for (let x = -5; x <= 5; x++) {
            for (let z = -4; z <= 4; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                g.set(x, y, z, y === 13 ? '#f7f7ff' : z < 0 && Math.abs(x) <= 2 ? '#ffffff' : '#9692b3');
            }
        }
    }
    for (const side of [-1, 1]) {
        g.set(side * 5, 9, -1, '#f4f4ff');
        g.set(side * 5, 8, -1, '#ffe4d6');
        g.set(side * 4, 12, -3, '#c8b8ff');
    }

    // 3. Head & soft violet eyes
    sculptChibiHead(g, '#e4e0f2', {
        brow: '#3a3054', top: '#6d57a8', mid: '#8c74cc', bot: '#a993e6', hi: '#d6c8ff',
    });

    // 4. Silver-white wavy crown, bangs & flowing back hair
    fillEllipsoid(g, 0, 21, 0.4, 7.6, 5.9, 6.2, (x, y, z) => {
        if (z < -1 && y < 22 && Math.abs(x) <= 5) return null;
        if (y >= 23 && z <= 2 && Math.abs(x) <= 5) return '#ffffff';
        return (x + z) % 3 === 0 ? '#dad5eb' : '#eeecf7';
    });
    for (const side of [-1, 1]) {
        for (let y = 15; y <= 21; y++) {
            g.set(side * 6, y, -3, '#e5e2f2');
            g.set(side * 6, y, -2, '#d5d0e8');
            if (y <= 17) g.set(side * 5, y, -5, '#e8e5f5');
        }
        // Elf ears
        g.set(side * 7, 19, -1, '#ffe2d4');
        g.set(side * 8, 19, -1, '#f5cbb8');
    }
    for (let x = -5; x <= 5; x++) {
        const ax = Math.abs(x);
        const minBangY = ax === 0 ? 19 : ax === 1 ? 20 : ax <= 4 ? 21 : 17;
        for (let y = minBangY; y <= 24; y++) {
            g.set(x, y, -6, y === 23 ? '#ffffff' : '#e6e2f2');
        }
    }
    for (let y = 5; y <= 21; y++) {
        const t = (21 - y) / 16;
        const rx = Math.round(7.4 + Math.sin(t * Math.PI * 0.78) * 2.1);
        const minZ = y >= 15 ? 0 : 2;
        const baseMaxZ = 6 + Math.round(Math.sin(t * Math.PI) * 1.2);
        const tone = y >= 15 ? '#eceaf7' : y >= 9 ? '#d7d3e8' : '#b8b2cf';
        for (let x = -rx; x <= rx; x++) {
            const ax = Math.abs(x);
            if (y === 5 && (ax === 2 || ax === 5 || ax >= 8)) continue;
            const maxZ = Math.min(8, baseMaxZ + Math.round(Math.cos(x * 0.65 + y * 0.3) * 0.7));
            for (let z = minZ; z <= maxZ; z++) {
                if (z < 3 && ax < 6 && y < 14) continue;
                g.set(x, y, z, (x + y) % 4 === 0 ? '#f5f4fc' : tone);
            }
        }
    }

    // 5. Curved silver-lavender dragon horns (y = 25..31) & delicate ahoge
    for (const side of [-1, 1]) {
        const hornPts: readonly (readonly [number, number, number])[] = [
            [4, 25, -1], [4, 26, -1], [5, 26, -1], [5, 27, -1],
            [5, 28, 0], [4, 29, 0], [4, 30, 0], [4, 31, 0],
        ];
        for (let i = 0; i < hornPts.length; i++) {
            const [dx, hy, hz] = hornPts[i];
            const col = i < 3 ? '#c2b9de' : i < 6 ? '#e1dcf2' : '#ffffff';
            g.set(side * dx, hy, hz, col);
            if (i < 5) g.set(side * dx, hy, hz + 1, '#b6add4');
        }
    }
    for (const [ax, ay] of [[0, 26], [0, 27], [1, 28], [2, 29], [1, 30], [0, 30]] as const) {
        g.set(ax, ay, 0, '#f2f0fa');
    }

    // 6. Curled silver dragon tail behind (z = 5..10)
    const tailPts: readonly (readonly [number, number, number])[] = [
        [0, 5, 5], [1, 5, 6], [2, 5, 7], [4, 6, 8], [6, 7, 8], [7, 8, 7], [8, 9, 6], [7, 10, 5],
    ];
    for (let i = 0; i < tailPts.length; i++) {
        const [tx, ty, tz] = tailPts[i];
        const col = i >= 6 ? '#c8b8ff' : '#d5d0e8';
        g.set(tx, ty, tz, col);
        g.set(tx, ty + 1, tz, '#ebe8f7');
    }

    // 7. Cute floating pale-blue ghost buddy beside left shoulder (-X)
    for (let dx = -11; dx <= -9; dx++) {
        for (let dy = 14; dy <= 17; dy++) {
            for (let dz = -1; dz <= 1; dz++) {
                if (dy === 17 && (dx === -11 || dx === -9) && dz !== 0) continue;
                g.set(dx, dy, dz, dy === 14 ? '#a9d5ff' : '#d8eeff', dy >= 16);
            }
        }
    }
    g.set(-10, 16, -2, '#3c4d73');
    g.set(-9, 16, -2, '#3c4d73');

    const V = 0.044;
    return g.build(V, V, V, 0, -0.5, 0, true);
}

/**
 * 3D voxel mascot hero 小书灵:
 * vibrant warm ginger-orange long hair, sparkling amber eyes, floral hair clip,
 * cream & olive scholar dress with rust-orange sash, holding an open spellbook in front.
 * Front faces -Z, grounded at minPos.y = 0.
 */
export function buildBookGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Taupe scholar shoes & socks (y = 0..4)
    for (const side of [-1, 1]) {
        const bx = side * 2;
        for (let y = 0; y <= 3; y++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (let z = -3; z <= 1; z++) {
                    if (y === 3 && z === -3) continue;
                    if (Math.abs(dx) === 1 && (z === -3 || z === 1) && y >= 1) continue;
                    g.set(bx + dx, y, z, y === 0 ? '#5e4c3e' : y <= 2 ? '#8f7965' : '#cfc2ae');
                }
            }
        }
        g.set(bx, 4, -1, '#ebe2cf');
        g.set(bx, 4, 0, '#ebe2cf');
    }

    // 2. Cream & dark-olive scholar dress with terracotta sash (y = 4..13)
    for (let y = 4; y <= 9; y++) {
        const t = (y - 4) / 5;
        const rx = 6.3 - t * 2.1;
        const rz = 4.9 - t * 1.4;
        for (let x = -6; x <= 6; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const ax = Math.abs(x);
                if (z < 0 && ax <= 2) {
                    g.set(x, y, z, y === 9 ? '#cc5c2a' : '#f4ecd8');
                } else if (y === 9) {
                    g.set(x, y, z, '#363b2a');
                } else {
                    g.set(x, y, z, (x + y) % 3 === 0 ? '#4d523c' : '#353a2a');
                }
            }
        }
        // Hanging terracotta sash ribbon on front-right
        if (y >= 5 && y <= 8) g.set(-1, y, -4, '#d9652b');
    }
    for (let y = 10; y <= 13; y++) {
        const t = (y - 10) / 3;
        const rx = 5.4 - t * 2.0;
        const rz = 4.2 - t * 1.2;
        for (let x = -5; x <= 5; x++) {
            for (let z = -4; z <= 4; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                g.set(x, y, z, y === 13 ? '#f4ecd8' : z < 0 && Math.abs(x) <= 1 ? '#353a2a' : '#e6dcc5');
            }
        }
    }
    for (const side of [-1, 1]) {
        g.set(side * 5, 10, -2, '#ebe2cf');
        g.set(side * 4, 10, -4, '#ffe4d6');
    }

    // 3. Open 3D spellbook held in front of chest (z = -6..-4, y = 8..12)
    for (let bx = -3; bx <= 3; bx++) {
        for (let by = 8; by <= 11; by++) {
            const isSpine = bx === 0;
            const isCover = Math.abs(bx) === 3 || by === 8;
            g.set(bx, by, -5, isSpine ? '#6e3b1b' : isCover ? '#7d4420' : '#fff7e0');
            if (!isSpine) g.set(bx, by, -6, isCover ? '#6e3b1b' : '#f7e9c4');
        }
    }
    g.set(0, 7, -5, '#e86f30');
    g.set(2, 10, -6, '#ffd452', true);

    // 4. Head & warm amber eyes
    sculptChibiHead(g, '#c95022', {
        brow: '#4a1d0c', top: '#80390c', mid: '#c9761c', bot: '#eba434', hi: '#ffe07d',
    });

    // 5. Lush ginger-orange hair & cream flower hair ornament
    fillEllipsoid(g, 0, 21, 0.4, 7.6, 5.9, 6.2, (x, y, z) => {
        if (z < -1 && y < 22 && Math.abs(x) <= 5) return null;
        if (y >= 23 && z <= 2 && Math.abs(x) <= 5) return '#f28b49';
        return (x + z) % 3 === 0 ? '#de6a31' : '#c95222';
    });
    for (const side of [-1, 1]) {
        for (let y = 14; y <= 21; y++) {
            g.set(side * 6, y, -3, '#d45c26');
            g.set(side * 6, y, -2, '#c44b1d');
            if (y <= 18) g.set(side * 5, y, -5, '#de6a31');
        }
    }
    for (let x = -5; x <= 5; x++) {
        const ax = Math.abs(x);
        const minBangY = ax === 0 ? 19 : ax === 1 ? 20 : ax <= 4 ? 21 : 17;
        for (let y = minBangY; y <= 24; y++) {
            g.set(x, y, -6, y === 23 ? '#f28b49' : '#d45d28');
        }
    }
    for (let y = 5; y <= 21; y++) {
        const t = (21 - y) / 16;
        const rx = Math.round(7.4 + Math.sin(t * Math.PI * 0.72) * 2.0);
        const minZ = y >= 15 ? 0 : 2;
        const baseMaxZ = 6 + Math.round(Math.sin(t * Math.PI) * 1.2);
        const tone = y >= 14 ? '#d45c26' : y >= 9 ? '#c44b1d' : '#a83b14';
        for (let x = -rx; x <= rx; x++) {
            const ax = Math.abs(x);
            if (y === 5 && (ax === 3 || ax >= 8)) continue;
            const maxZ = Math.min(8, baseMaxZ + Math.round(Math.cos(x * 0.6 + y * 0.3) * 0.6));
            for (let z = minZ; z <= maxZ; z++) {
                if (z < 3 && ax < 6 && y < 14) continue;
                g.set(x, y, z, (x + y) % 4 === 0 ? '#e8783c' : tone);
            }
        }
    }
    // Cream-and-amber floral clip on screen-right (-X)
    for (let dy = 21; dy <= 24; dy++) {
        g.set(-7, dy, -2, dy === 22 || dy === 23 ? '#fff5dc' : '#d9c49e');
        g.set(-8, dy, -1, dy === 22 ? '#ffd452' : '#f2e4c4');
    }

    const V = 0.044;
    return g.build(V, V, V, 0, -0.5, 0, true);
}

/**
 * 3D voxel mascot hero 星瞳猫:
 * periwinkle-blue to orchid-pink gradient wavy hair, fluffy cat ears,
 * heterochromia crimson & gold eyes, glowing cyan star hairpin, dark starlight dress & curled cat tail.
 * Front faces -Z, grounded at minPos.y = 0.
 */
export function buildCatGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Dark boots & white-cuffed lilac socks (y = 0..4)
    for (const side of [-1, 1]) {
        const bx = side * 2;
        for (let y = 0; y <= 3; y++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (let z = -3; z <= 1; z++) {
                    if (y === 3 && z === -3) continue;
                    if (Math.abs(dx) === 1 && (z === -3 || z === 1) && y >= 1) continue;
                    g.set(bx + dx, y, z, y === 0 ? '#1b1838' : y <= 2 ? '#312c5c' : '#f0ecff');
                }
            }
        }
        g.set(bx, 4, -1, '#ffe4d6');
        g.set(bx, 4, 0, '#ffe4d6');
    }

    // 2. Dark starlight gothic skirt & top with lavender ribbons (y = 5..13)
    for (let y = 5; y <= 9; y++) {
        const t = (y - 5) / 4;
        const rx = 6.0 - t * 2.0;
        const rz = 4.6 - t * 1.4;
        for (let x = -6; x <= 6; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                if (y === 5 && r2 > 0.70) {
                    g.set(x, y, z, '#dcd4ff');
                } else {
                    g.set(x, y, z, (x + y) % 3 === 0 ? '#3a3469' : '#232045');
                }
            }
        }
    }
    for (let y = 10; y <= 13; y++) {
        const t = (y - 10) / 3;
        const rx = 5.2 - t * 1.9;
        const rz = 4.0 - t * 1.2;
        for (let x = -5; x <= 5; x++) {
            for (let z = -4; z <= 4; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                g.set(x, y, z, y === 12 && z < 0 && Math.abs(x) <= 1 ? '#7ae8ff' : '#28254d');
            }
        }
    }
    g.set(0, 12, -4, '#7ae8ff', true);
    for (const side of [-1, 1]) {
        g.set(side * 5, 10, -1, '#dcd4ff');
        g.set(side * 5, 9, -1, '#ffe4d6');
    }

    // 3. Head with iconic heterochromia eyes (crimson-rose left, golden-amber right)
    sculptChibiHead(
        g,
        '#6e7ee6',
        { brow: '#2e1638', top: '#8f1745', mid: '#d12c66', bot: '#ff6699', hi: '#ffc2d6' },
        { brow: '#2e1638', top: '#8c5210', mid: '#d48d1e', bot: '#f5be3b', hi: '#fff0a6' },
    );

    // 4. Periwinkle-to-orchid gradient wavy hair & cyan star hairpin
    fillEllipsoid(g, 0, 21, 0.4, 7.5, 5.8, 6.1, (x, y, z) => {
        if (z < -1 && y < 22 && Math.abs(x) <= 5) return null;
        if (y >= 23 && z <= 2 && Math.abs(x) <= 5) return '#8fa2ff';
        return (x + z) % 3 === 0 ? '#7c8af0' : '#6b79e3';
    });
    for (const side of [-1, 1]) {
        for (let y = 13; y <= 21; y++) {
            const col = y >= 17 ? '#7985eb' : '#ba75eb';
            g.set(side * 6, y, -3, col);
            g.set(side * 6, y, -2, col);
            if (y <= 17) g.set(side * 5, y, -5, '#c97ef0');
        }
    }
    for (let x = -5; x <= 5; x++) {
        const ax = Math.abs(x);
        const minBangY = ax === 0 ? 19 : ax === 1 ? 20 : ax <= 4 ? 21 : 17;
        for (let y = minBangY; y <= 24; y++) {
            g.set(x, y, -6, y === 23 ? '#98abff' : '#7a87ed');
        }
    }
    for (let y = 5; y <= 21; y++) {
        const t = (21 - y) / 16;
        const rx = Math.round(7.4 + Math.sin(t * Math.PI * 0.78) * 2.2);
        const minZ = y >= 15 ? 0 : 2;
        const baseMaxZ = 6 + Math.round(Math.sin(t * Math.PI) * 1.3);
        const tone = y >= 16 ? '#7080e6' : y >= 11 ? '#9e70e6' : '#d67ae8';
        for (let x = -rx; x <= rx; x++) {
            const ax = Math.abs(x);
            if (y === 5 && (ax === 2 || ax === 5 || ax >= 8)) continue;
            const maxZ = Math.min(8, baseMaxZ + Math.round(Math.cos(x * 0.7 + y * 0.35) * 0.8));
            for (let z = minZ; z <= maxZ; z++) {
                if (z < 3 && ax < 6 && y < 14) continue;
                g.set(x, y, z, (x + y) % 4 === 0 && y < 12 ? '#eda1ff' : tone);
            }
        }
    }

    // Cyan 4-point star hairpin on screen-right (-X)
    g.set(-5, 23, -5, '#64f5ff', true);
    g.set(-5, 24, -5, '#c2fdff', true);
    g.set(-5, 22, -5, '#64f5ff', true);
    g.set(-4, 23, -5, '#64f5ff', true);
    g.set(-6, 23, -4, '#64f5ff', true);

    // 5. Fluffy 3D cat ears with pink inner triangles (y = 25..30) & ahoge
    for (const side of [-1, 1]) {
        for (let dy = 0; dy <= 5; dy++) {
            const span = dy <= 1 ? 2 : dy <= 3 ? 1 : 0;
            for (let dx = -span; dx <= span; dx++) {
                const ex = side * (5 + dx);
                g.set(ex, 25 + dy, -1, dy >= 1 && dy <= 3 && dx === 0 ? '#ffb6c8' : '#6c7ae0');
                g.set(ex, 25 + dy, 0, '#5a68cc');
                if (dy <= 2) g.set(ex, 25 + dy, 1, '#5a68cc');
            }
        }
    }
    for (const [ax, ay] of [[0, 26], [0, 27], [1, 28], [2, 29], [3, 29], [3, 28]] as const) {
        g.set(ax, ay, 0, '#7c8af0');
    }

    // 6. Curled gradient cat tail sweeping out behind
    const tailPts: readonly (readonly [number, number, number])[] = [
        [0, 6, 5], [-2, 6, 6], [-4, 6, 7], [-6, 7, 7], [-7, 8, 6], [-8, 10, 5], [-7, 11, 4],
    ];
    for (let i = 0; i < tailPts.length; i++) {
        const [tx, ty, tz] = tailPts[i];
        const col = i >= 4 ? '#d97ceb' : '#7b87eb';
        g.set(tx, ty, tz, col);
        g.set(tx, ty + 1, tz, i >= 4 ? '#eda1ff' : '#9678eb');
    }

    const V = 0.044;
    return g.build(V, V, V, 0, -0.5, 0, true);
}

/**
 * 3D voxel mascot hero 金斧姬:
 * honey-blonde wavy hair with large curved ahoge, dark ribbon knots, sapphire-blue eyes,
 * black-and-crimson gothic battle dress with gold trim, and a giant black-and-gold double battleaxe.
 * Front faces -Z, grounded at minPos.y = 0.
 */
export function buildAxeGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Black gothic boots with crimson trim (y = 0..4)
    for (const side of [-1, 1]) {
        const bx = side * 2;
        for (let y = 0; y <= 3; y++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (let z = -3; z <= 1; z++) {
                    if (y === 3 && z === -3) continue;
                    if (Math.abs(dx) === 1 && (z === -3 || z === 1) && y >= 1) continue;
                    g.set(bx + dx, y, z, y === 0 ? '#141118' : y === 3 ? '#8c1d2e' : '#26212b');
                }
            }
        }
        g.set(bx, 4, -1, '#ffe4d6');
        g.set(bx, 4, 0, '#ffe4d6');
    }

    // 2. Black-and-crimson pleated battle dress with gold waist belt (y = 4..13)
    for (let y = 4; y <= 9; y++) {
        const t = (y - 4) / 5;
        const rx = 6.3 - t * 2.1;
        const rz = 4.9 - t * 1.5;
        for (let x = -6; x <= 6; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                if (y === 4 || (y === 5 && r2 > 0.72)) {
                    g.set(x, y, z, '#9e1f34');
                } else if (y === 9) {
                    g.set(x, y, z, z < 0 && Math.abs(x) <= 2 ? '#f0c048' : '#1d1924');
                } else {
                    g.set(x, y, z, (x + y) % 3 === 0 ? '#2f2938' : '#1c1821');
                }
            }
        }
    }
    for (let y = 10; y <= 13; y++) {
        const t = (y - 10) / 3;
        const rx = 5.4 - t * 2.0;
        const rz = 4.2 - t * 1.2;
        for (let x = -5; x <= 5; x++) {
            for (let z = -4; z <= 4; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                g.set(x, y, z, y === 13 ? '#b8253d' : z < 0 && x === 0 ? '#f0c048' : '#231e29');
            }
        }
    }
    for (const side of [-1, 1]) {
        g.set(side * 5, 10, -1, '#9e1f34');
        g.set(side * 5, 9, -1, '#ffe4d6');
    }

    // 3. Head & sapphire-blue sparkling eyes
    sculptChibiHead(g, '#e6b24c', {
        brow: '#332210', top: '#13317a', mid: '#1d58c4', bot: '#3ea4ff', hi: '#9ce0ff',
    });

    // 4. Voluminous honey-blonde wavy hair, black ribbon bows & large golden ahoge
    fillEllipsoid(g, 0, 21, 0.4, 7.6, 5.9, 6.2, (x, y, z) => {
        if (z < -1 && y < 22 && Math.abs(x) <= 5) return null;
        if (y >= 23 && z <= 2 && Math.abs(x) <= 5) return '#ffe38f';
        return (x + z) % 3 === 0 ? '#f5c762' : '#e0a53f';
    });
    for (const side of [-1, 1]) {
        for (let y = 13; y <= 21; y++) {
            g.set(side * 6, y, -3, '#edb953');
            g.set(side * 6, y, -2, '#db9e39');
            if (y <= 18) g.set(side * 5, y, -5, '#f5c969');
        }
        // Dark obsidian ribbon bows near upper temples
        for (let dx = 5; dx <= 7; dx++) {
            g.set(side * dx, 24, -2, '#211c26');
            g.set(side * dx, 25, -1, '#2d2633');
        }
        g.set(side * 6, 24, -3, '#f0c048');
    }
    for (let x = -5; x <= 5; x++) {
        const ax = Math.abs(x);
        const minBangY = ax === 0 ? 19 : ax === 1 ? 20 : ax <= 4 ? 21 : 17;
        for (let y = minBangY; y <= 24; y++) {
            g.set(x, y, -6, y === 23 ? '#ffe494' : '#f2c15c');
        }
    }
    for (let y = 5; y <= 21; y++) {
        const t = (21 - y) / 16;
        const rx = Math.round(7.5 + Math.sin(t * Math.PI * 0.78) * 2.2);
        const minZ = y >= 15 ? 0 : 2;
        const baseMaxZ = 6 + Math.round(Math.sin(t * Math.PI) * 1.3);
        const tone = y >= 14 ? '#f2c15c' : y >= 9 ? '#e0a53f' : '#c98d2e';
        for (let x = -rx; x <= rx; x++) {
            const ax = Math.abs(x);
            if (y === 5 && (ax === 2 || ax === 5 || ax >= 8)) continue;
            const maxZ = Math.min(8, baseMaxZ + Math.round(Math.cos(x * 0.65 + y * 0.3) * 0.8));
            for (let z = minZ; z <= maxZ; z++) {
                if (z < 3 && ax < 6 && y < 14) continue;
                g.set(x, y, z, (x + y) % 4 === 0 ? '#ffe085' : tone);
            }
        }
    }
    // Large golden curved ahoge (y = 26..32)
    const ahogePts: readonly (readonly [number, number])[] = [
        [0, 26], [0, 27], [1, 28], [2, 29], [3, 31], [4, 31], [5, 31], [6, 30], [6, 29], [5, 28],
    ];
    for (let i = 0; i < ahogePts.length; i++) {
        const [ax, ay] = ahogePts[i];
        g.set(ax, ay, 0, i >= 4 && i <= 7 ? '#ffe38f' : '#ebba54');
        if (i < 8) g.set(ax, ay, 1, '#d99e38');
    }

    // 5. Giant black-and-gold double-headed battleaxe held on screen-right (-X)
    const axX = -9;
    const axZ = -2;
    // Long handle shaft (y = 6..24)
    for (let y = 6; y <= 24; y++) {
        const grip = y === 6 || y === 10 || y === 17 || y === 24;
        g.set(axX, y, axZ, grip ? '#f0c048' : '#26212c');
        g.set(axX, y, axZ + 1, grip ? '#d9a432' : '#1b1721');
    }
    // Broad sculpted double axe blades (y = 17..24, x = -13..-6)
    for (let y = 17; y <= 24; y++) {
        const edge = y === 17 || y === 24;
        const flare = Math.abs(y - 20.5) >= 2.2 ? 4 : 3;
        for (let dx = -flare; dx <= flare - 1; dx++) {
            const x = axX + dx;
            if (x >= -6) continue;
            const isSharp = Math.abs(dx) >= flare - 1 || edge;
            const col = isSharp ? '#ffe07d' : '#241f2b';
            g.set(x, y, axZ, col, isSharp && edge);
            if (!isSharp) g.set(x, y, axZ + 1, '#1a1620');
        }
    }
    // Glowing silver-gold axe core gem
    g.set(axX - 1, 20, axZ - 1, '#fff6cc', true);
    g.set(axX - 1, 21, axZ - 1, '#ffd452', true);

    const V = 0.044;
    return g.build(V, V, V, 0, -0.5, 0, true);
}

/** Build the 3D voxel model for any mascot hero id ('fish' | 'dragon' | 'book' | 'cat' | 'axe'). */
export function buildHeroVoxelGeometry(heroId: string): VoxelGeometryData {
    switch (heroId) {
        case 'dragon':
        case 'chatgpt-dragon':
            return buildDragonGeometry();
        case 'book':
        case 'claude-book':
            return buildBookGeometry();
        case 'cat':
        case 'gemini-cat':
            return buildCatGeometry();
        case 'axe':
        case 'grok-axe':
            return buildAxeGeometry();
        case 'fish':
        default:
            return buildFishGeometry();
    }
}

/**
 * 3D voxel meme weapon 「不烧心」 (Cryo-Cooled Calm Rifle):
 * hollow triangle navy/silver buttstock, round blue cooling dial on receiver,
 * glowing ice-cyan top coolant tank on twin brackets, ribbed silver radiator shrouds,
 * and a 4-blade frost crystal cross muzzle at -X. Grounded at minPos.y = 0.
 */
export function buildBushaoxinWeaponGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Hollow triangle navy & silver buttstock (x = +8..+16, y = 1..10)
    for (let x = 8; x <= 16; x++) {
        const t = (x - 8) / 8;
        const yBot = Math.round(5 - t * 4);
        const yTop = Math.round(9 + t * 1);
        for (let y = yBot; y <= yTop; y++) {
            const isHole = x >= 11 && x <= 14 && y >= yBot + 2 && y <= yTop - 2;
            if (isHole) continue;
            for (let z = -1; z <= 1; z++) {
                const col = x === 16
                    ? '#8ca4bd'
                    : x === 15
                        ? '#dce8f5'
                        : y === yTop
                            ? '#35547a'
                            : '#1b2f4a';
                g.set(x, y, z, col);
            }
        }
    }
    // Silver stock collar (x = 7, y = 6..9)
    g.fillBox(7, 6, -1, 7, 9, 1, '#cfddea');

    // 2. Pistol grip (grounded at y = 0), trigger guard & compact silver mag (x = -2..+6)
    for (let y = 0; y <= 6; y++) {
        const shift = Math.floor((6 - y) * 0.35);
        for (let x = 4 + shift; x <= 6 + shift; x++) {
            for (let z = -1; z <= 1; z++) {
                const frontStrap = x === 4 + shift || y === 0;
                g.set(x, y, z, frontStrap ? '#cedce8' : '#1b2f4a');
            }
        }
    }
    // Trigger guard & trigger
    for (let x = 1; x <= 4; x++) g.set(x, 3, 0, '#bacbd9');
    g.set(1, 4, 0, '#bacbd9');
    g.set(1, 5, 0, '#bacbd9');
    g.set(3, 5, 0, '#456990');
    // Compact silver box magazine (x = -3..0, y = 2..6)
    for (let x = -3; x <= 0; x++) {
        for (let y = 2; y <= 6; y++) {
            for (let z = -1; z <= 1; z++) {
                const groove = y >= 4 && (x === -2 || x === 0) && Math.abs(z) === 1;
                g.set(x, y, z, groove ? '#6c849c' : '#dce8f5');
            }
        }
    }

    // 3. Receiver & barrel core (x = -13..+6, y = 6..11, z = -2..+2)
    for (let x = -13; x <= 6; x++) {
        for (let y = 6; y <= 11; y++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && (y === 6 || y === 11)) continue;
                const upperSilver = x >= -4 && y >= 9;
                const col = upperSilver
                    ? (y === 11 ? '#f2f8ff' : '#cfddea')
                    : y <= 7
                        ? '#172940'
                        : '#254266';
                g.set(x, y, z, col);
            }
        }
    }

    // Round ice-blue pressure gauge dial on both sides of receiver (x = -1..+2, y = 7..10, z = ±3)
    for (const side of [-1, 1]) {
        for (let x = -1; x <= 2; x++) {
            for (let y = 7; y <= 10; y++) {
                const corner = (x === -1 || x === 2) && (y === 7 || y === 10);
                if (corner) continue;
                const isRim = x === -1 || x === 2 || y === 7 || y === 10;
                const isNeedle = x === 0 && y === 9;
                g.set(x, y, side * 3, isRim ? '#c9daeb' : isNeedle ? '#0f1f33' : '#40b8ff', !isRim && !isNeedle);
            }
        }
    }

    // 4. Ribbed silver top radiator & under-barrel handguard (x = -12..-5)
    for (let x = -12; x <= -5; x++) {
        const rib = Math.abs(x) % 2 === 0;
        for (let z = -2; z <= 2; z++) {
            if (Math.abs(z) === 2 && !rib) continue;
            g.set(x, 12, z, rib ? '#e4effa' : '#7f99b2');
            g.set(x, 5, z, rib ? '#d8e6f5' : '#708aa3');
            if (rib && Math.abs(z) <= 1) g.set(x, 4, z, '#bfd2e6');
        }
    }

    // 5. Top glowing ice-cyan cylindrical coolant tank on twin brackets (x = -5..+5, y = 13..18)
    for (const bx of [-3, 3]) {
        g.fillBox(bx, 12, -1, bx + 1, 13, 1, '#294566');
    }
    for (let x = -5; x <= 5; x++) {
        const isCap = x <= -4 || x >= 4;
        for (let y = 13; y <= 18; y++) {
            for (let z = -2; z <= 2; z++) {
                const dy = y - 15.5;
                if (dy * dy + z * z > 6.6) continue;
                if (isCap) {
                    g.set(x, y, z, x === -5 || x === 5 ? '#96afc7' : '#e6f2ff');
                } else {
                    const hi = y >= 17 && z <= 0;
                    g.set(x, y, z, hi ? '#d6ffff' : y >= 15 ? '#66eeff' : '#2ec4f0', true);
                }
            }
        }
    }

    // 6. Iconic 4-blade X-shaped frost crystal muzzle at -X (x = -18..-14, y = 5..14)
    g.fillBox(-15, 8, -1, -13, 10, 1, '#5ce1ff', true);
    for (let step = 0; step <= 4; step++) {
        const mx = -15 - Math.floor(step * 0.75);
        for (const sy of [-1, 1]) {
            const my = 9 + sy * (step + 1);
            for (let z = -1; z <= 1; z++) {
                const tip = step >= 3 || Math.abs(z) === 0;
                g.set(mx, my, z, step >= 3 ? '#c9fcff' : tip ? '#5ce1ff' : '#289ad6', true);
            }
            // Cross blade along Z as well for full 3D silhouette
            const mz = sy * (step >= 2 ? 2 : 1);
            g.set(mx, 9, mz, step >= 3 ? '#c9fcff' : '#4ad8ff', true);
        }
    }

    const V = 0.044;
    return g.build(V, V, V, 0, -0.5, 0, true);
}

/**
 * 3D voxel meme weapon 「烧心」 (Twin-Barrel Magma Heartburn Shotgun):
 * charred-iron & crimson stock, glowing molten lava heart-core inside receiver,
 * oversized twin crimson shotgun barrels with flame vents, gold collars, and锯齿 under-blade.
 * Grounded at minPos.y = 0.
 */
export function buildShaoxinWeaponGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Heavy crimson & dark-iron stock + pistol grip grounded at y = 0 (x = +4..+15)
    for (let x = 7; x <= 15; x++) {
        const t = (x - 7) / 8;
        const yBot = Math.round(4 - t * 3);
        const yTop = Math.round(9 - t * 1);
        for (let y = yBot; y <= yTop; y++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && (y === yBot || y === yTop)) continue;
                const col = x === 15
                    ? '#211519'
                    : y === yTop
                        ? '#b82532'
                        : x === 11 && Math.abs(z) === 2
                            ? '#f2be46'
                            : '#4a1820';
                g.set(x, y, z, col);
            }
        }
    }
    for (let y = 0; y <= 6; y++) {
        const shift = Math.floor((6 - y) * 0.35);
        for (let x = 4 + shift; x <= 6 + shift; x++) {
            for (let z = -1; z <= 1; z++) {
                g.set(x, y, z, y === 0 ? '#f2be46' : x === 4 + shift ? '#8f222c' : '#29181d');
            }
        }
    }
    for (let x = 1; x <= 4; x++) g.set(x, 3, 0, '#f2be46');
    g.set(2, 4, 0, '#ff6b3d', true);

    // 2. Armored magma receiver with glowing molten Heart-Core (x = -3..+6, y = 5..14)
    for (let x = -3; x <= 6; x++) {
        for (let y = 5; y <= 14; y++) {
            for (let z = -3; z <= 3; z++) {
                if (Math.abs(z) === 3 && (y <= 6 || y >= 13 || x <= -2 || x >= 5)) continue;
                const goldTrim = (y === 14 || y === 5) && Math.abs(z) <= 2 && (x === -3 || x === 6);
                g.set(x, y, z, goldTrim ? '#f5c249' : y >= 12 ? '#a62430' : '#2e1f24');
            }
        }
    }
    // Sculpted glowing lava heart core visible on both flanks & crown (x = -1..+3, y = 7..13)
    const heartPts: readonly (readonly [number, number, string])[] = [
        [0, 12, '#ff592b'], [2, 12, '#ff592b'],
        [-1, 11, '#ff6b3d'], [0, 11, '#ffad42'], [1, 11, '#ff6b3d'], [2, 11, '#ffad42'], [3, 11, '#ff6b3d'],
        [-1, 10, '#ff6b3d'], [0, 10, '#fff29c'], [1, 10, '#fff29c'], [2, 10, '#ffad42'], [3, 10, '#ff6b3d'],
        [0, 9, '#ff8838'], [1, 9, '#fff29c'], [2, 9, '#ff8838'],
        [1, 8, '#ff592b'],
    ];
    for (const [hx, hy, hcol] of heartPts) {
        g.set(hx, hy, -3, hcol, true);
        g.set(hx, hy, 3, hcol, true);
    }
    g.fillBox(0, 14, -1, 2, 15, 1, '#ff7b38', true);

    // 3. Twin heavy crimson-and-iron shotgun barrels with glowing flame vents (x = -17..-4, y = 6..14)
    for (let x = -17; x <= -4; x++) {
        const isMuzzle = x <= -16;
        const isCollar = x === -15 || x === -9;
        const isVent = (x === -6 || x === -8 || x === -11 || x === -13);
        for (const bz of [-2, 2]) {
            for (let y = 7; y <= 13; y++) {
                for (let dz = -1; dz <= 1; dz++) {
                    const z = bz + dz;
                    if (Math.abs(z) > 3) continue;
                    if (Math.abs(z) === 3 && (y === 7 || y === 13)) continue;
                    if (isMuzzle && Math.abs(z) === 2 && (y === 9 || y === 10 || y === 11)) {
                        g.set(x, y, z, '#fff099', true);
                    } else if (isCollar) {
                        g.set(x, y, z, '#f5c249');
                    } else if (isVent && y === 10 && Math.abs(z) === 3) {
                        g.set(x, y, z, '#ff8833', true);
                    } else {
                        g.set(x, y, z, y >= 12 ? '#cf2d38' : y <= 8 ? '#241a1e' : '#3d2c33');
                    }
                }
            }
        }
        // Center bridge rib between twin barrels
        g.fillBox(x, 8, 0, x, 13, 0, isCollar ? '#f5c249' : '#9e202b');
    }

    // 4. Jagged crimson-and-gold flame bayonet / pump under-guard (x = -14..-6, y = 3..6)
    for (let x = -14; x <= -6; x++) {
        const tooth = Math.abs(x) % 2 === 1 ? 3 : 4;
        for (let y = tooth; y <= 6; y++) {
            for (let z = -1; z <= 1; z++) {
                if (y === 3 && z !== 0) continue;
                g.set(x, y, z, y <= 4 ? '#ff7a38' : '#591c24', y === 3);
            }
        }
    }

    const V = 0.044;
    return g.build(V, V, V, 0, -0.5, 0, true);
}

/**
 * 3D voxel meme weapon 「夯爆」 (Heavy Siege Ram-Cannon):
 * boxy obsidian-black & royal-gold riveted mortar body, slung pressurized yellow fuel drum,
 * top iron carry handle, and massive octagonal golden battering-ram muzzle collar at -X.
 * Grounded at minPos.y = 0.
 */
export function buildHangbaoWeaponGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Rear obsidian breech block, grip & pressurized golden fuel drum grounded at y = 0
    for (let y = 0; y <= 6; y++) {
        for (let x = 8; x <= 10; x++) {
            for (let z = -1; z <= 1; z++) {
                g.set(x, y, z, y === 0 ? '#f0be3d' : '#221e2b');
            }
        }
    }
    // Pressurized amber-gold fuel drum under rear (x = +1..+7, y = 0..5, z = -2..+2)
    for (let x = 1; x <= 7; x++) {
        const cap = x === 1 || x === 7;
        for (let y = 0; y <= 5; y++) {
            for (let z = -2; z <= 2; z++) {
                if ((y === 0 || y === 5) && Math.abs(z) === 2) continue;
                const glowStrip = !cap && x === 4 && y >= 2 && y <= 3 && Math.abs(z) === 2;
                g.set(x, y, z, cap ? '#2b2536' : glowStrip ? '#fff5ad' : y >= 3 ? '#ffd24c' : '#d49622', glowStrip);
            }
        }
    }
    // Rear counterweight bumper (x = +10..+15, y = 6..13)
    for (let x = 10; x <= 15; x++) {
        for (let y = 6; y <= 13; y++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && (y === 6 || y === 13)) continue;
                const gold = x === 15 || (x === 13 && (y === 6 || y === 13));
                g.set(x, y, z, gold ? '#f2c144' : '#1d1a26');
            }
        }
    }

    // 2. Massive boxy obsidian siege barrel with royal-gold reinforcement bands & rivets (x = -10..+10, y = 5..16)
    for (let x = -10; x <= 10; x++) {
        const isBand = x === 9 || x === 3 || x === -4;
        for (let y = 5; y <= 16; y++) {
            for (let z = -3; z <= 3; z++) {
                const corner = Math.abs(z) === 3 && (y === 5 || y === 16);
                if (corner) continue;
                const rivet = !isBand && (x === 6 || x === 0 || x === -7) && (y === 7 || y === 14) && Math.abs(z) === 3;
                const col = isBand
                    ? (y >= 14 ? '#ffe47a' : '#dda52c')
                    : rivet
                        ? '#ffe47a'
                        : y >= 14
                            ? '#342f42'
                            : '#1e1b29';
                g.set(x, y, z, col);
            }
        }
    }
    // Heavy top iron & gold carry handle (x = -3..+5, y = 17..19)
    g.fillBox(4, 17, -1, 5, 18, 1, '#dda52c');
    g.fillBox(-3, 17, -1, -2, 18, 1, '#dda52c');
    g.fillBox(-3, 19, -1, 5, 19, 1, '#2a2538');

    // 3. Giant octagonal golden battering-ram muzzle collar at -X (x = -17..-11, y = 3..18, z = -4..+4)
    for (let x = -16; x <= -11; x++) {
        for (let y = 3; y <= 18; y++) {
            for (let z = -4; z <= 4; z++) {
                const dy = Math.abs(y - 10.5);
                const dz = Math.abs(z);
                if (dy + dz > 9.5) continue; // crisp octagonal chamfer
                const inBore = x <= -14 && dy <= 3.0 && dz <= 2;
                if (inBore) {
                    if (x === -14) g.set(x, y, z, dy <= 1.5 && dz <= 1 ? '#fff9c4' : '#ffaa2b', true);
                    continue;
                }
                const outerEdge = dy >= 6.5 || dz === 4 || x === -16 || x === -11;
                g.set(x, y, z, outerEdge ? (y >= 12 ? '#ffe680' : '#eba828') : '#292436');
            }
        }
    }
    // 4 golden battering-ram impact studs on front face (x = -17)
    for (const [sy, sz] of [[15, -2], [15, 2], [6, -2], [6, 2]] as const) {
        g.fillBox(-17, sy, sz, -17, sy + 1, sz, '#fff099', true);
    }

    const V = 0.044;
    return g.build(V, V, V, 0, -0.5, 0, true);
}

/**
 * 3D voxel meme weapon 「红温」 (Overheated Crimson Steam Rotary Minigun):
 * rear crimson D-handle, copper-wrapped red motor housing, twin brass steam exhaust pipes,
 * slung crimson-and-brass drum, red pressure dial, and 4 glowing hot-pink/crimson rotary barrels.
 * Grounded at minPos.y = 0.
 */
export function buildHongwenWeaponGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Rear crimson D-ring spade handle (x = +10..+15, y = 3..11)
    for (let x = 10; x <= 15; x++) {
        for (let y = 3; y <= 11; y++) {
            const hole = x >= 12 && x <= 13 && y >= 5 && y <= 9;
            if (hole) continue;
            for (let z = -1; z <= 1; z++) {
                g.set(x, y, z, x >= 14 || y === 11 ? '#e0284a' : '#8f172d');
            }
        }
    }

    // 2. Underslung crimson-and-brass pressurized drum grounded at y = 0 (x = -2..+6, y = 0..5)
    for (let x = -2; x <= 6; x++) {
        const brassBand = x <= -1 || x >= 5;
        for (let y = 0; y <= 5; y++) {
            for (let z = -2; z <= 2; z++) {
                if ((y === 0 || y === 5) && Math.abs(z) === 2) continue;
                g.set(x, y, z, brassBand ? (y >= 3 ? '#f0ad56' : '#b5712a') : (y >= 3 ? '#d62246' : '#87142b'));
            }
        }
    }

    // 3. Crimson cylindrical motor body wrapped in 3 copper coils (x = -1..+10, y = 5..14, z = -3..+3)
    for (let x = -1; x <= 10; x++) {
        const isCoil = x === 8 || x === 6 || x === 4;
        const isFrontCollar = x <= 1;
        for (let y = 5; y <= 14; y++) {
            for (let z = -3; z <= 3; z++) {
                const dy = y - 9.5;
                if (dy * dy + z * z > 18.5) continue;
                if (isFrontCollar) {
                    g.set(x, y, z, y >= 11 ? '#f5b864' : '#bd782e');
                } else if (isCoil && (Math.abs(z) >= 2 || y >= 13 || y <= 6)) {
                    g.set(x, y, z, y >= 11 ? '#f2b15c' : '#a86524');
                } else {
                    g.set(x, y, z, y >= 12 ? '#f2385a' : y >= 8 ? '#c91e3e' : '#801327');
                }
            }
        }
    }
    // Overloaded red pressure dial on both sides (x = +1..+3, y = 8..11, z = ±4)
    for (const side of [-1, 1]) {
        for (let x = 1; x <= 3; x++) {
            for (let y = 8; y <= 11; y++) {
                if ((x === 1 || x === 3) && (y === 8 || y === 11)) continue;
                const rim = x === 1 || x === 3 || y === 8 || y === 11;
                g.set(x, y, side * 4, rim ? '#e69f49' : '#ff2e5f', !rim);
            }
        }
        // Brass side guard bar
        g.fillBox(2, 6, side * 3, 6, 7, side * 3, '#d9913d');
    }

    // 4. Twin brass steam exhaust chimneys on top + glowing steam puffs (x = +2..+7, y = 14..20)
    for (const cx of [2, 6]) {
        for (let y = 14; y <= 18; y++) {
            const cap = y === 18;
            const span = cap ? 1 : 0;
            for (let dx = -span; dx <= 1; dx++) {
                for (let z = -1; z <= 1; z++) {
                    if (cap && Math.abs(z) === 1 && dx === -1) continue;
                    g.set(cx + dx, y, z, cap ? '#f5ba69' : '#bf792e');
                }
            }
        }
        g.set(cx, 19, 0, '#ffe3ec', true);
        g.set(cx + 1, 20, 0, '#ffffff', true);
    }

    // 5. 4-barrel rotary cluster with brass collar & glowing hot-pink/crimson tips (x = -17..-2)
    const barrelOffsets: readonly (readonly [number, number])[] = [
        [12, -1], [12, 2], [8, -1], [8, 2],
    ];
    for (let x = -17; x <= -2; x++) {
        const isClamp = x === -9 || x === -10;
        const isRedHot = x <= -11;
        if (isClamp) {
            for (let y = 6; y <= 14; y++) {
                for (let z = -3; z <= 3; z++) {
                    if (Math.abs(y - 10) + Math.abs(z) > 6) continue;
                    g.set(x, y, z, y >= 11 ? '#f5b864' : '#b8722a');
                }
            }
            continue;
        }
        for (const [by, bz] of barrelOffsets) {
            for (let dy = 0; dy <= 1; dy++) {
                for (let dz = -1; dz <= 0; dz++) {
                    const y = by + dy;
                    const z = bz + dz;
                    if (isRedHot) {
                        const col = x <= -15 ? '#ff8ca8' : x <= -13 ? '#ff3868' : '#d91e49';
                        g.set(x, y, z, col, x <= -13);
                    } else {
                        g.set(x, y, z, dy === 1 ? '#8a675a' : '#57403a');
                    }
                }
            }
        }
    }

    const V = 0.044;
    return g.build(V, V, V, 0, -0.5, 0, true);
}

/**
 * 3D voxel meme weapon 「大结果」 (Apex Astral Split-Rail Launcher):
 * royal-purple & pearl-white stock, swept golden angel/crown wings on receiver,
 * symmetrical upper & lower gold-lined railgun prongs, and a levitating violet-cyan plasma sphere.
 * Grounded at minPos.y = 0.
 */
export function buildDajieguoWeaponGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Royal-purple & pearl-white stock + grip grounded at y = 0 (x = +3..+16)
    for (let x = 7; x <= 16; x++) {
        const t = (x - 7) / 9;
        const yBot = Math.round(4 - t * 3);
        const yTop = Math.round(10 - t * 2);
        for (let y = yBot; y <= yTop; y++) {
            for (let z = -1; z <= 1; z++) {
                const col = x >= 15
                    ? '#6f42b5'
                    : y >= yTop - 1 && x <= 13
                        ? '#f5f0ff'
                        : '#3e2170';
                g.set(x, y, z, col);
            }
        }
    }
    for (let y = 0; y <= 6; y++) {
        const shift = Math.floor((6 - y) * 0.35);
        for (let x = 4 + shift; x <= 6 + shift; x++) {
            for (let z = -1; z <= 1; z++) {
                g.set(x, y, z, y === 0 ? '#f5c84c' : '#351c61');
            }
        }
    }
    for (let x = 1; x <= 4; x++) g.set(x, 3, 0, '#4c2b85');
    g.set(3, 4, 0, '#ffd859');

    // 2. Pearl-white & deep-violet accelerator receiver (x = -4..+7, y = 5..15, z = -2..+2)
    for (let x = -4; x <= 7; x++) {
        for (let y = 5; y <= 15; y++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && (y === 5 || y === 15)) continue;
                const centerStripe = y >= 9 && y <= 11;
                const pearlPanel = !centerStripe && x >= -2 && x <= 4 && (y >= 12 || y <= 8);
                g.set(
                    x, y, z,
                    centerStripe ? '#5a319e' : pearlPanel ? '#f2edfc' : '#321a5c',
                );
            }
        }
    }

    // 3. Swept golden crown / angel wings flanking receiver & rising above comb (x = +3..+12, y = 11..19)
    const wingPts: readonly (readonly [number, number])[] = [
        [3, 12], [4, 13], [5, 13], [5, 14], [6, 14], [6, 15], [7, 15], [7, 16],
        [8, 16], [8, 17], [9, 17], [10, 18], [11, 18], [12, 19],
        [6, 12], [7, 13], [8, 14], [9, 15], [10, 15],
        [4, 16], [5, 17], [6, 18], [7, 19],
    ];
    for (const side of [-1, 1]) {
        for (const [wx, wy] of wingPts) {
            const z = wy >= 16 ? side * 2 : side * 3;
            g.set(wx, wy, z, wy >= 17 ? '#fff099' : '#f2bd3d');
            if (wy >= 15) g.set(wx, wy, side * 1, '#d99f26');
        }
    }

    // 4. Symmetrical split upper & lower purple-and-gold railgun prongs (x = -18..-5)
    for (let x = -18; x <= -5; x++) {
        const hookedTip = x <= -16;
        // Upper prong (y = 14..17, inner gold rail at y = 14, hook down to y = 13 at tip)
        for (let y = hookedTip ? 13 : 14; y <= 17; y++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && y === 17) continue;
                const goldJaw = y <= 14 || x <= -17 || (x === -5 && y <= 15);
                g.set(x, y, z, goldJaw ? (y === 14 ? '#ffe680' : '#e6ae35') : '#46267d');
            }
        }
        // Lower prong (y = 3..6, inner gold rail at y = 6, hook up to y = 7 at tip)
        for (let y = 3; y <= (hookedTip ? 7 : 6); y++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && y === 3) continue;
                const goldJaw = y >= 6 || x <= -17 || (x === -5 && y >= 5);
                g.set(x, y, z, goldJaw ? (y === 6 ? '#ffe680' : '#e6ae35') : '#46267d');
            }
        }
    }

    // 5. Levitating glowing violet-magenta & cyan-rimmed plasma sphere between the rails! (center x=-12, y=10, z=0)
    fillEllipsoid(g, -12, 10, 0, 2.9, 2.9, 2.9, (x, y, z, _nx, _ny, _nz, r2) => {
        if (r2 > 0.72 && (Math.abs(z) <= 1 || y === 12 || y === 8)) return '#54f2ff';
        if (x <= -13 && y >= 11 && z <= 0) return '#ffffff';
        return r2 < 0.35 ? '#f5b8ff' : '#cc5cff';
    }, true);

    const V = 0.044;
    return g.build(V, V, V, 0, -0.5, 0, true);
}

/**
 * Build the 3D voxel model for any meme weapon id
 * ('bushaoxin' | 'shaoxin' | 'hangbao' | 'hongwen' | 'dajieguo').
 */
export function buildWeaponVoxelGeometry(weaponId: string): VoxelGeometryData {
    switch (weaponId) {
        case 'shaoxin':
        case 'weapon-shaoxin':
            return buildShaoxinWeaponGeometry();
        case 'hangbao':
        case 'weapon-hangbao':
            return buildHangbaoWeaponGeometry();
        case 'hongwen':
        case 'weapon-hongwen':
            return buildHongwenWeaponGeometry();
        case 'dajieguo':
        case 'weapon-dajieguo':
            return buildDajieguoWeaponGeometry();
        case 'bushaoxin':
        case 'weapon-bushaoxin':
        default:
            return buildBushaoxinWeaponGeometry();
    }
}



