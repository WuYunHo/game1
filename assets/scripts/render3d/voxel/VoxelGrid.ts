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
