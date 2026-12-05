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

export function hashInt(x: number, y: number, z: number): number {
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

    setRaw(x: number, y: number, z: number, cell: VoxelCell) {
        const ix = Math.round(x);
        const iy = Math.round(y);
        const iz = Math.round(z);
        const key = packCoord(ix, iy, iz);
        this.cells.set(key, cell);
        this.coords.set(key, [ix, iy, iz]);
    }

    /**
     * Downsample this voxel grid by an integer block factor (2 = 1/2 resolution, 4 = 1/4 resolution).
     * Picks the dominant crisp palette color in each factor³ block (preserving emissive highlights).
     */
    downsample(factor: 1 | 2 | 4): VoxelGrid {
        if (factor <= 1) return this;
        type Bucket = {
            cx: number;
            cy: number;
            cz: number;
            counts: Map<number, { count: number; cell: VoxelCell }>;
            bestEmissive: VoxelCell | null;
        };
        const buckets = new Map<number, Bucket>();
        for (const [key, cell] of this.cells) {
            const coord = this.coords.get(key)!;
            const cx = Math.floor(coord[0] / factor);
            const cy = Math.floor(coord[1] / factor);
            const cz = Math.floor(coord[2] / factor);
            const cKey = packCoord(cx, cy, cz);
            let b = buckets.get(cKey);
            if (!b) {
                b = { cx, cy, cz, counts: new Map(), bestEmissive: null };
                buckets.set(cKey, b);
            }
            if (cell.emissive && !b.bestEmissive) b.bestEmissive = cell;
            const colKey = (Math.round(cell.r * 255) << 16)
                | (Math.round(cell.g * 255) << 8)
                | Math.round(cell.b * 255);
            const entry = b.counts.get(colKey);
            if (entry) entry.count++;
            else b.counts.set(colKey, { count: 1, cell });
        }
        const out = new VoxelGrid();
        for (const b of buckets.values()) {
            let chosen = b.bestEmissive;
            if (!chosen) {
                let maxCount = -1;
                for (const entry of b.counts.values()) {
                    if (entry.count > maxCount) {
                        maxCount = entry.count;
                        chosen = entry.cell;
                    }
                }
            }
            if (chosen) out.setRaw(b.cx, b.cy, b.cz, chosen);
        }
        return out;
    }

    /** Build voxel mesh at 1 / 1/2 / 1/4 resolution while preserving world footprint and ground alignment. */
    buildAtResolution(
        factor: 1 | 2 | 4,
        vx: number,
        vy = vx,
        vz = vx,
        originX = 0,
        originY = 0,
        originZ = 0,
        symmetricZShade = false,
    ): VoxelGeometryData {
        if (factor <= 1) {
            return this.build(vx, vy, vz, originX, originY, originZ, symmetricZShade);
        }
        const coarse = this.downsample(factor);
        const shift = (factor - 1) * 0.5;
        return coarse.build(
            vx * factor,
            vy * factor,
            vz * factor,
            (originX - shift) / factor,
            (originY - shift) / factor,
            (originZ - shift) / factor,
            symmetricZShade,
        );
    }

    build(
        vx: number,
        vy = vx,
        vz = vx,
        originX = 0,
        originY = 0,
        originZ = 0,
        symmetricZShade = false,
        maxMergeSpan = 0,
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

        type SliceCell = {
            r: number;
            g: number;
            b: number;
            shade: number;
            ao0: number;
            ao1: number;
            ao2: number;
            ao3: number;
            mode: 0 | 1 | 2 | 3; // 3 = 2D uniform, 2 = 1D along u, 1 = 1D along v, 0 = corner AO
            sig: string;
        };

        type SliceBucket = {
            minU: number;
            maxU: number;
            minV: number;
            maxV: number;
            entries: Array<{ u: number; v: number; cell: SliceCell }>;
        };

        for (let fi = 0; fi < FACES.length; fi++) {
            const f = FACES[fi];
            const nSign = f.nx + f.ny + f.nz;
            const faceShade = symmetricZShade && f.nz > 0 ? 0.90 : f.shade;
            const uIdx = f.uAxis[0] !== 0 ? 0 : f.uAxis[1] !== 0 ? 1 : 2;
            const vIdx = f.vAxis[0] !== 0 ? 0 : f.vAxis[1] !== 0 ? 1 : 2;

            // Identify corner indices by (su, sv) signs to detect 1D/2D AO invariance losslessly
            let idxNN = 0, idxPN = 0, idxPP = 0, idxNP = 0;
            for (let c = 0; c < 4; c++) {
                const [su, sv] = f.uvSigns[c];
                if (su < 0 && sv < 0) idxNN = c;
                else if (su > 0 && sv < 0) idxPN = c;
                else if (su > 0 && sv > 0) idxPP = c;
                else idxNP = c;
            }

            const slices = new Map<number, SliceBucket>();

            for (const [key, cell] of this.cells) {
                const coord = this.coords.get(key)!;
                const ix = coord[0];
                const iy = coord[1];
                const iz = coord[2];
                if (this.has(ix + f.nx, iy + f.ny, iz + f.nz)) continue;

                const d = f.nx !== 0 ? ix : f.ny !== 0 ? iy : iz;
                const u = coord[uIdx];
                const v = coord[vIdx];
                const shade = cell.emissive ? 1.0 : faceShade;

                let ao0 = 3, ao1 = 3, ao2 = 3, ao3 = 3;
                if (!cell.emissive) {
                    const bx = ix + f.nx;
                    const by = iy + f.ny;
                    const bz = iz + f.nz;
                    for (let c = 0; c < 4; c++) {
                        const [su, sv] = f.uvSigns[c];
                        const s1 = this.has(bx + f.uAxis[0] * su, by + f.uAxis[1] * su, bz + f.uAxis[2] * su) ? 1 : 0;
                        const s2 = this.has(bx + f.vAxis[0] * sv, by + f.vAxis[1] * sv, bz + f.vAxis[2] * sv) ? 1 : 0;
                        const cn = this.has(
                            bx + f.uAxis[0] * su + f.vAxis[0] * sv,
                            by + f.uAxis[1] * su + f.vAxis[1] * sv,
                            bz + f.uAxis[2] * su + f.vAxis[2] * sv,
                        ) ? 1 : 0;
                        const level = s1 && s2 ? 0 : 3 - (s1 + s2 + cn);
                        if (c === 0) ao0 = level;
                        else if (c === 1) ao1 = level;
                        else if (c === 2) ao2 = level;
                        else ao3 = level;
                    }
                }

                const aos = [ao0, ao1, ao2, ao3];
                let mode: 0 | 1 | 2 | 3 = 0;
                if (ao0 === ao1 && ao1 === ao2 && ao2 === ao3) {
                    mode = 3;
                } else if (aos[idxNN] === aos[idxPN] && aos[idxNP] === aos[idxPP]) {
                    mode = 2; // constant along u -> merge horizontally
                } else if (aos[idxNN] === aos[idxNP] && aos[idxPN] === aos[idxPP]) {
                    mode = 1; // constant along v -> merge vertically
                }

                const sig = mode === 0
                    ? ''
                    : `${mode}|${cell.r}|${cell.g}|${cell.b}|${shade}|${ao0},${ao1},${ao2},${ao3}`;

                let bucket = slices.get(d);
                if (!bucket) {
                    bucket = { minU: u, maxU: u, minV: v, maxV: v, entries: [] };
                    slices.set(d, bucket);
                } else {
                    if (u < bucket.minU) bucket.minU = u;
                    if (u > bucket.maxU) bucket.maxU = u;
                    if (v < bucket.minV) bucket.minV = v;
                    if (v > bucket.maxV) bucket.maxV = v;
                }
                bucket.entries.push({
                    u,
                    v,
                    cell: { r: cell.r, g: cell.g, b: cell.b, shade, ao0, ao1, ao2, ao3, mode, sig },
                });
            }

            const gd = 0.5 * nSign;
            for (const [d, bucket] of slices) {
                const spanU = bucket.maxU - bucket.minU + 1;
                const spanV = bucket.maxV - bucket.minV + 1;
                const grid = new Array<SliceCell | null>(spanU * spanV).fill(null);
                for (let i = 0; i < bucket.entries.length; i++) {
                    const e = bucket.entries[i];
                    grid[(e.v - bucket.minV) * spanU + (e.u - bucket.minU)] = e.cell;
                }

                const planeD = d + gd;
                for (let lv = 0; lv < spanV; lv++) {
                    const rowOff = lv * spanU;
                    for (let lu = 0; lu < spanU; lu++) {
                        const anchor = grid[rowOff + lu];
                        if (!anchor) continue;

                        let w = 1;
                        let h = 1;
                        const spanCap = maxMergeSpan > 0 ? maxMergeSpan : 1e9;
                        if (anchor.mode === 3) {
                            while (lu + w < spanU && w < spanCap) {
                                const next = grid[rowOff + lu + w];
                                if (!next || next.sig !== anchor.sig) break;
                                w++;
                            }
                            outerV: while (lv + h < spanV && h < spanCap) {
                                const nextRow = (lv + h) * spanU;
                                for (let k = 0; k < w; k++) {
                                    const next = grid[nextRow + lu + k];
                                    if (!next || next.sig !== anchor.sig) break outerV;
                                }
                                h++;
                            }
                        } else if (anchor.mode === 2) {
                            while (lu + w < spanU && w < spanCap) {
                                const next = grid[rowOff + lu + w];
                                if (!next || next.sig !== anchor.sig) break;
                                w++;
                            }
                        } else if (anchor.mode === 1) {
                            while (lv + h < spanV && h < spanCap) {
                                const next = grid[(lv + h) * spanU + lu];
                                if (!next || next.sig !== anchor.sig) break;
                                h++;
                            }
                        }

                        for (let dv = 0; dv < h; dv++) {
                            const rOff = (lv + dv) * spanU + lu;
                            for (let du = 0; du < w; du++) {
                                grid[rOff + du] = null;
                            }
                        }

                        const u0 = bucket.minU + lu;
                        const u1 = u0 + w - 1;
                        const v0 = bucket.minV + lv;
                        const v1 = v0 + h - 1;
                        const baseVert = positions.length / 3;
                        const aos = [anchor.ao0, anchor.ao1, anchor.ao2, anchor.ao3];

                        for (let c = 0; c < 4; c++) {
                            const [su, sv] = f.uvSigns[c];
                            const gu = su < 0 ? u0 - 0.5 : u1 + 0.5;
                            const gv = sv < 0 ? v0 - 0.5 : v1 + 0.5;
                            const gx = f.nx !== 0 ? planeD : f.uAxis[0] !== 0 ? gu : gv;
                            const gy = f.ny !== 0 ? planeD : f.uAxis[1] !== 0 ? gu : gv;
                            const gz = f.nz !== 0 ? planeD : f.uAxis[2] !== 0 ? gu : gv;
                            const px = (gx - originX) * vx;
                            const py = (gy - originY) * vy;
                            const pz = (gz - originZ) * vz;

                            positions.push(px, py, pz);
                            normals.push(f.nx, f.ny, f.nz);
                            uvs.push(c === 1 || c === 2 ? w : 0, c >= 2 ? h : 0);

                            if (px < minX) minX = px;
                            if (py < minY) minY = py;
                            if (pz < minZ) minZ = pz;
                            if (px > maxX) maxX = px;
                            if (py > maxY) maxY = py;
                            if (pz > maxZ) maxZ = pz;

                            const light = anchor.shade * AO_CURVE[aos[c]];
                            colors.push(
                                Math.min(1, anchor.r * light),
                                Math.min(1, anchor.g * light),
                                Math.min(1, anchor.b * light),
                                1,
                            );
                        }

                        if (anchor.ao0 + anchor.ao2 > anchor.ao1 + anchor.ao3) {
                            indices.push(baseVert, baseVert + 1, baseVert + 2, baseVert, baseVert + 2, baseVert + 3);
                        } else {
                            indices.push(baseVert + 1, baseVert + 2, baseVert + 3, baseVert + 1, baseVert + 3, baseVert);
                        }
                        faceCount++;
                    }
                }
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

export type VoxelMergePart = {
    geo: VoxelGeometryData;
    x?: number;
    y?: number;
    z?: number;
    rotYDeg?: number;
    scale?: number;
};

/**
 * Combine multiple static voxel geometries (sharing the same vertex-color material) into a single mesh
 * to eliminate redundant scene nodes and draw calls, staying safely within 16-bit vertex indices.
 */
export function mergeVoxelGeometries(parts: readonly VoxelMergePart[]): VoxelGeometryData {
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
    let voxelCount = 0;
    let faceCount = 0;

    for (let p = 0; p < parts.length; p++) {
        const part = parts[p];
        const g = part.geo;
        const ox = part.x ?? 0;
        const oy = part.y ?? 0;
        const oz = part.z ?? 0;
        const s = part.scale ?? 1;
        const rad = ((part.rotYDeg ?? 0) * Math.PI) / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const baseVert = positions.length / 3;
        const vertCount = g.positions.length / 3;

        for (let i = 0; i < vertCount; i++) {
            const i3 = i * 3;
            const lx = g.positions[i3] * s;
            const ly = g.positions[i3 + 1] * s;
            const lz = g.positions[i3 + 2] * s;
            const wx = lx * cos + lz * sin + ox;
            const wy = ly + oy;
            const wz = -lx * sin + lz * cos + oz;
            positions.push(wx, wy, wz);

            const nx = g.normals[i3];
            const ny = g.normals[i3 + 1];
            const nz = g.normals[i3 + 2];
            normals.push(nx * cos + nz * sin, ny, -nx * sin + nz * cos);

            const i2 = i * 2;
            uvs.push(g.uvs[i2], g.uvs[i2 + 1]);

            const i4 = i * 4;
            colors.push(g.colors[i4], g.colors[i4 + 1], g.colors[i4 + 2], g.colors[i4 + 3]);

            if (wx < minX) minX = wx;
            if (wy < minY) minY = wy;
            if (wz < minZ) minZ = wz;
            if (wx > maxX) maxX = wx;
            if (wy > maxY) maxY = wy;
            if (wz > maxZ) maxZ = wz;
        }

        for (let i = 0; i < g.indices.length; i++) {
            indices.push(baseVert + g.indices[i]);
        }
        voxelCount += g.voxelCount;
        faceCount += g.faceCount;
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
        voxelCount,
        faceCount,
    };
}


export function fillEllipsoid(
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
