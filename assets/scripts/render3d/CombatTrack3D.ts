/**
 * Subway-style 3D voxel + pixel tunnel track. Rules stay in ZombieGateModel.
 * Architecture, characters, crates, corals, projectiles, and portals are sculpted from
 * fine-grained multi-voxel meshes with baked vertex AO; gates remain crisp pixel billboards.
 */
import {
    Camera, Color, FogInfo, gfx, HorizontalTextAlignment, Label, Layers, Material, Mesh,
    MeshRenderer, Node, primitives, Quat, Scene, SpriteFrame, Texture2D, UITransform, utils, Vec3,
    Vec4, VerticalTextAlignment,
} from 'cc';
import { BATTLE_CONFIG, resolveEnemyDef } from '../core/ZombieGateConfig';
import { ZombieGateModel, ZG_RULES, WEAPONS, evalShotPhase } from '../core/ZombieGateModel';
import { getCombatPixelBitmaps, type CombatPixelKey, type PixelBitmap } from './CombatPixelArt';
import {
    bakeRoadChunkLighting, bakeTunnelBayLighting,
    buildArchBayGeometry, buildCrateGeometry, buildCrateGlowGeometry,
    buildExitGateGeometry, buildGateArchGeometry, buildGateGlowGeometry,
    buildGatePedestalGeometry, buildHeroVoxelGeometry, buildTestHeroVoxelGeometry,
    buildPlatformSegGeometry, buildRoadSegGeometry, buildShotGeometry, buildSquirrelGeometry,
    buildThemePropGeometry, buildWallBayGeometry, buildWallLanternGeometry,
    buildWeaponVoxelGeometry, mergeVoxelGeometries,
    type TunnelThemeId, type VoxelGateKind, type VoxelGeometryData, type VoxelMergePart,
} from './voxel/index';
import { getArmoryDef, getStageTheme } from '../meta/index';
import {
    DEFAULT_PIXEL_QUALITY, pixelQualityScale, type PixelQuality,
} from '../ui/combat/CombatHudUi';
import type { HeroModelVersion, UpgradeCelebrationState } from '../ui/out/OutOfMatchTypes';

/** Lane 0 is screen-left. This camera shows world +X on the left, so left lane uses +X. */
const LANE_X = [2.15, 0, -2.15];
const ROW_Z = 2.35;
const LANE_SPAN = 2.15;
const ROAD_ROWS = 21;
const ROAD_CHUNK_ROWS = 3;
const ROAD_CHUNKS = Math.ceil(ROAD_ROWS / ROAD_CHUNK_ROWS);
const TUNNEL_SEGS = 12;
const ARCH_EVERY = 2;
const BAY_LEN = ROW_Z * ARCH_EVERY;
const PLATFORM_TOP_Y = 0.60;
const ROAD_TOP_Y = 0.068;
const MAX_VISIBLE_SHOT_MESHES = 44;
const MAX_FEEDBACK_SLOTS = 16;
const TUNNEL_CLEAR_COLOR = new Color(10, 28, 43, 255);
const SQUAD_OFFSETS = [
    [-0.56, -0.88], [0.56, -0.88],
    [-1.02, -1.5], [0.04, -1.42], [1.02, -1.5],
    [-0.46, -2.02], [0.48, -2.02], [-1.26, -1.84],
];

export type OutOfMatchShowcaseState = {
    page: string;
    heroTab?: string;
    heroId?: string;
    heroAsset?: string;
    previewHeroId?: string;
    weaponId?: string;
    previewWeaponId?: string;
    previewYaw?: number;
    previewPitch?: number;
    stage: number;
    equippedWeaponTier?: number | string;
    initialUnits: number;
    result?: 'won' | 'lost' | null;
    activeAffixesCount?: number;
    upgradeFx?: UpgradeCelebrationState | null;
};

type TunnelThemeVisuals = {
    atmosphereHex: string;
    tunnelTintHex: string;
    ceilingTexKey: 'tunnelCeiling' | 'tunnelCeilingRed' | 'tunnelCeilingYellow';
    lanternHaloHex: string;
    lanternCoreHex: string;
    lanternPoolHex: string;
    propEvenLeftHex: string;
    propEvenRightHex: string;
    exitPortalGlowHex: string;
    startLineFallbackHex: string;
    moteHexes: readonly [string, string, string];
    moteSpeedMul: number;
};

const TUNNEL_THEME_VISUALS: Record<TunnelThemeId, TunnelThemeVisuals> = {
    blue: {
        atmosphereHex: '#0a1c2b',
        tunnelTintHex: '#ffffff',
        ceilingTexKey: 'tunnelCeiling',
        lanternHaloHex: '#ffca6e',
        lanternCoreHex: '#fff7dc',
        lanternPoolHex: '#ffcf7a',
        propEvenLeftHex: '#5aece0',
        propEvenRightHex: '#ff8ec0',
        exitPortalGlowHex: '#64f5ec',
        startLineFallbackHex: '#e2b657',
        moteHexes: ['#7aece6', '#ffe29e', '#ffa8cc'],
        moteSpeedMul: 1.0,
    },
    red: {
        atmosphereHex: '#220b0e',
        tunnelTintHex: '#ffffff',
        ceilingTexKey: 'tunnelCeilingRed',
        lanternHaloHex: '#ff6a38',
        lanternCoreHex: '#fff0c2',
        lanternPoolHex: '#ff783c',
        propEvenLeftHex: '#ff5a2e',
        propEvenRightHex: '#ff9e44',
        exitPortalGlowHex: '#ff7438',
        startLineFallbackHex: '#ff8a4c',
        moteHexes: ['#ff5e36', '#ffa047', '#ffe28a'],
        moteSpeedMul: 1.45,
    },
    yellow: {
        atmosphereHex: '#24190a',
        tunnelTintHex: '#ffffff',
        ceilingTexKey: 'tunnelCeilingYellow',
        lanternHaloHex: '#ffd859',
        lanternCoreHex: '#ffffde',
        lanternPoolHex: '#ffe070',
        propEvenLeftHex: '#ffd64d',
        propEvenRightHex: '#fff099',
        exitPortalGlowHex: '#ffe066',
        startLineFallbackHex: '#ffe066',
        moteHexes: ['#ffe470', '#ffc447', '#fff8cc'],
        moteSpeedMul: 0.85,
    },
};

const LINEAR_FILTER_TEXTURES = new Set<CombatPixelKey>([
    'lampGlow',
    'shadow',
    'gateCurtain',
    'energyBeam',
    'tunnelCeiling',
    'tunnelCeilingRed',
    'tunnelCeilingYellow',
    'roadDetail',
    'stoneDetail',
]);

const CLAMP_WRAP_TEXTURES = new Set<CombatPixelKey>([
    'lampGlow',
    'shadow',
    'muzzle',
    'spark',
    'aggro',
]);

type ArtFrames = Partial<Record<
    'fish' | 'chatgpt-dragon' | 'claude-book' | 'gemini-cat' | 'grok-axe'
    | 'weapon-bushaoxin' | 'weapon-shaoxin' | 'weapon-hangbao' | 'weapon-hongwen' | 'weapon-dajieguo'
    | 'squirrel' | 'gate-add' | 'gate-sub' | 'gate-mul' | 'gate-div'
    | 'tunnel-paving' | 'coral-rose' | 'coral-jade',
    SpriteFrame
>>;

type ActorEntry = {
    node: Node;
    renderer: MeshRenderer;
    label?: Label;
    lastLabelText?: string;
    lastLabelScale?: number;
};

type TunnelBay = {
    node: Node;
    renderer: MeshRenderer;
};

type RoadSeg = {
    node: Node;
    renderer: MeshRenderer;
};

type ThemeTunnelMeshes = {
    roadChunk: Mesh;
    bayEven: Mesh;
    bayOdd: Mesh;
    exitGate: Mesh;
};

type FeedbackSlot = {
    label: Label;
    boundId: number;
    lastText: string;
    lastFontSize: number;
    lastHex: string;
    lastAlpha: number;
    color: Color;
};

type ParsedRgb = readonly [number, number, number];

const RGB_CACHE = new Map<string, ParsedRgb>();
function parseHexRgb01(hex: string): ParsedRgb {
    let cached = RGB_CACHE.get(hex);
    if (cached) return cached;
    const clean = hex.startsWith('#') ? hex.slice(1) : hex;
    cached = [
        parseInt(clean.slice(0, 2), 16) / 255,
        parseInt(clean.slice(2, 4), 16) / 255,
        parseInt(clean.slice(4, 6), 16) / 255,
    ] as const;
    RGB_CACHE.set(hex, cached);
    return cached;
}

const BASE_QUAD = primitives.quad();
const DEG2RAD = Math.PI / 180;

/** Unit cube face definitions (6 faces x 4 corners) with directional brightness matching voxel AO look. */
const CUBE_FACES: ReadonlyArray<{
    shade: number;
    corners: readonly (readonly [number, number, number])[];
}> = [
    // +Y top
    { shade: 1.08, corners: [[-0.5, 0.5, -0.5], [-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5]] },
    // -Y bottom
    { shade: 0.62, corners: [[-0.5, -0.5, 0.5], [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5]] },
    // -Z front (camera-facing)
    { shade: 0.98, corners: [[-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5], [0.5, -0.5, -0.5]] },
    // +Z back
    { shade: 0.78, corners: [[0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, -0.5, 0.5]] },
    // +X left
    { shade: 0.88, corners: [[0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [0.5, -0.5, 0.5]] },
    // -X right
    { shade: 0.80, corners: [[-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-0.5, -0.5, -0.5]] },
];

/**
 * Single-draw-call dynamic 3D cube batcher for tumbling voxel collapse debris.
 */
class CubeBatch3D {
    readonly node: Node;
    private readonly renderer: MeshRenderer;
    private readonly mesh: Mesh;
    private readonly maxCubes: number;
    private readonly positions: Float32Array;
    private readonly normals: Float32Array;
    private readonly uvs: Float32Array;
    private readonly colors: Float32Array;
    private readonly indices: Uint16Array;
    private readonly minPos = new Vec3();
    private readonly maxPos = new Vec3();
    private count = 0;

    constructor(parent: Node, name: string, material: Material, maxCubes: number) {
        this.maxCubes = maxCubes;
        const maxVerts = maxCubes * 24;
        const maxIndices = maxCubes * 36;
        this.positions = new Float32Array(maxVerts * 3);
        this.normals = new Float32Array(maxVerts * 3);
        this.uvs = new Float32Array(maxVerts * 2);
        this.colors = new Float32Array(maxVerts * 4);
        this.indices = new Uint16Array(maxIndices);

        for (let c = 0; c < maxCubes; c++) {
            const vCube = c * 24;
            const iCube = c * 36;
            for (let f = 0; f < 6; f++) {
                const vb = vCube + f * 4;
                const ib = iCube + f * 6;
                this.indices[ib] = vb;
                this.indices[ib + 1] = vb + 1;
                this.indices[ib + 2] = vb + 2;
                this.indices[ib + 3] = vb;
                this.indices[ib + 4] = vb + 2;
                this.indices[ib + 5] = vb + 3;
                for (let k = 0; k < 4; k++) {
                    const nOff = (vb + k) * 3;
                    this.normals[nOff] = 0;
                    this.normals[nOff + 1] = 1;
                    this.normals[nOff + 2] = 0;
                }
            }
        }

        const initGeo: primitives.IDynamicGeometry = {
            positions: this.positions.subarray(0, 24 * 3),
            normals: this.normals.subarray(0, 24 * 3),
            uvs: this.uvs.subarray(0, 24 * 2),
            colors: this.colors.subarray(0, 24 * 4),
            indices16: this.indices.subarray(0, 36),
            minPos: { x: -1, y: -1, z: -1 },
            maxPos: { x: 1, y: 1, z: 1 },
        };
        this.mesh = utils.MeshUtils.createDynamicMesh(0, initGeo, undefined, {
            maxSubMeshes: 1,
            maxSubMeshVertices: maxVerts,
            maxSubMeshIndices: maxIndices,
        });

        this.node = new Node(name);
        this.node.layer = Layers.Enum.DEFAULT;
        parent.addChild(this.node);
        this.renderer = this.node.addComponent(MeshRenderer);
        this.renderer.mesh = this.mesh;
        this.renderer.material = material;
        this.node.active = false;
    }

    begin() {
        this.count = 0;
        this.minPos.set(1e6, 1e6, 1e6);
        this.maxPos.set(-1e6, -1e6, -1e6);
    }

    pushCube(x: number, y: number, z: number, size: number, rxDeg: number, ryDeg: number, rzDeg: number, hex: string) {
        if (this.count >= this.maxCubes || size <= 0.005) return;
        const [r0, g0, b0] = parseHexRgb01(hex);
        const rx = rxDeg * DEG2RAD;
        const ry = ryDeg * DEG2RAD;
        const rz = rzDeg * DEG2RAD;
        const cx = Math.cos(rx), sx = Math.sin(rx);
        const cy = Math.cos(ry), sy = Math.sin(ry);
        const cz = Math.cos(rz), sz = Math.sin(rz);

        // R = Ry * Rx * Rz
        const m00 = cy * cz + sy * sx * sz;
        const m01 = -cy * sz + sy * sx * cz;
        const m02 = sy * cx;
        const m10 = cx * sz;
        const m11 = cx * cz;
        const m12 = -sx;
        const m20 = -sy * cz + cy * sx * sz;
        const m21 = sy * sz + cy * sx * cz;
        const m22 = cy * cx;

        let vIdx = this.count * 24;
        for (let f = 0; f < 6; f++) {
            const face = CUBE_FACES[f];
            const sh = face.shade;
            const r = Math.min(1, r0 * sh);
            const g = Math.min(1, g0 * sh);
            const b = Math.min(1, b0 * sh);
            for (let k = 0; k < 4; k++) {
                const corner = face.corners[k];
                const lx = corner[0] * size;
                const ly = corner[1] * size;
                const lz = corner[2] * size;
                const wx = x + m00 * lx + m01 * ly + m02 * lz;
                const wy = y + m10 * lx + m11 * ly + m12 * lz;
                const wz = z + m20 * lx + m21 * ly + m22 * lz;
                const pOff = vIdx * 3;
                this.positions[pOff] = wx;
                this.positions[pOff + 1] = wy;
                this.positions[pOff + 2] = wz;
                if (wx < this.minPos.x) this.minPos.x = wx;
                if (wy < this.minPos.y) this.minPos.y = wy;
                if (wz < this.minPos.z) this.minPos.z = wz;
                if (wx > this.maxPos.x) this.maxPos.x = wx;
                if (wy > this.maxPos.y) this.maxPos.y = wy;
                if (wz > this.maxPos.z) this.maxPos.z = wz;

                const cOff = vIdx * 4;
                this.colors[cOff] = r;
                this.colors[cOff + 1] = g;
                this.colors[cOff + 2] = b;
                this.colors[cOff + 3] = 1;
                vIdx++;
            }
        }
        this.count++;
    }

    flush() {
        if (this.count <= 0) {
            if (this.node.active) this.node.active = false;
            return;
        }
        if (!this.node.active) this.node.active = true;
        const n = this.count;
        this.mesh.updateSubMesh(0, {
            positions: this.positions.subarray(0, n * 24 * 3),
            normals: this.normals.subarray(0, n * 24 * 3),
            uvs: this.uvs.subarray(0, n * 24 * 2),
            colors: this.colors.subarray(0, n * 24 * 4),
            indices16: this.indices.subarray(0, n * 36),
            minPos: this.minPos,
            maxPos: this.maxPos,
        });
        this.renderer.onGeometryChanged();
    }
}

/**
 * Single-draw-call dynamic 3D quad batcher (shadows, HP bars, aggro icons, ambient glows, sparks).
 * Eliminates hundreds of per-entity Nodes, world-matrix updates, and draw calls during dense waves.
 */
class QuadBatch3D {
    readonly node: Node;
    private readonly renderer: MeshRenderer;
    private readonly mesh: Mesh;
    private readonly maxQuads: number;
    private readonly positions: Float32Array;
    private readonly normals: Float32Array;
    private readonly uvs: Float32Array;
    private readonly colors: Float32Array;
    private readonly indices: Uint16Array;
    private readonly minPos = new Vec3();
    private readonly maxPos = new Vec3();
    private count = 0;

    constructor(parent: Node, name: string, material: Material, maxQuads: number) {
        this.maxQuads = maxQuads;
        const maxVerts = maxQuads * 4;
        const maxIndices = maxQuads * 6;
        this.positions = new Float32Array(maxVerts * 3);
        this.normals = new Float32Array(maxVerts * 3);
        this.uvs = new Float32Array(maxVerts * 2);
        this.colors = new Float32Array(maxVerts * 4);
        this.indices = new Uint16Array(maxIndices);

        const qUvs = BASE_QUAD.uvs ?? [0, 1, 1, 1, 0, 0, 1, 0];
        const qIdx = BASE_QUAD.indices ?? [0, 1, 2, 1, 3, 2];
        for (let q = 0; q < maxQuads; q++) {
            const vBase = q * 4;
            const uvOff = vBase * 2;
            for (let k = 0; k < 8; k++) this.uvs[uvOff + k] = qUvs[k];
            const nOff = vBase * 3;
            for (let c = 0; c < 4; c++) {
                this.normals[nOff + c * 3] = 0;
                this.normals[nOff + c * 3 + 1] = 1;
                this.normals[nOff + c * 3 + 2] = 0;
            }
            const iOff = q * 6;
            for (let k = 0; k < 6; k++) this.indices[iOff + k] = vBase + qIdx[k];
        }

        const initGeo: primitives.IDynamicGeometry = {
            positions: this.positions.subarray(0, 12),
            normals: this.normals.subarray(0, 12),
            uvs: this.uvs.subarray(0, 8),
            colors: this.colors.subarray(0, 16),
            indices16: this.indices.subarray(0, 6),
            minPos: { x: -1, y: -1, z: -1 },
            maxPos: { x: 1, y: 1, z: 1 },
        };
        this.mesh = utils.MeshUtils.createDynamicMesh(0, initGeo, undefined, {
            maxSubMeshes: 1,
            maxSubMeshVertices: maxVerts,
            maxSubMeshIndices: maxIndices,
        });

        this.node = new Node(name);
        this.node.layer = Layers.Enum.DEFAULT;
        parent.addChild(this.node);
        this.renderer = this.node.addComponent(MeshRenderer);
        this.renderer.mesh = this.mesh;
        this.renderer.material = material;
        this.node.active = false;
    }

    begin() {
        this.count = 0;
        this.minPos.set(1e6, 1e6, 1e6);
        this.maxPos.set(-1e6, -1e6, -1e6);
    }

    /** Upright quad facing camera (-Z), matching placeFlatRect / placeQuad(rotX=0, rotY=180). */
    pushUpright(x: number, y: number, z: number, w: number, h: number, hex: string, alpha = 1) {
        if (this.count >= this.maxQuads) return;
        const [r, g, b] = parseHexRgb01(hex);
        const qPos = BASE_QUAD.positions;
        const vOff = this.count * 12;
        const cOff = this.count * 16;
        for (let c = 0; c < 4; c++) {
            const bx = qPos[c * 3];
            const by = qPos[c * 3 + 1];
            // scale(-w, -h, 1) followed by rotY(180): (-(-bx * w), -by * h, 0) = (+bx * w, -by * h, 0)
            const wx = x + bx * w;
            const wy = y - by * h;
            const wz = z;
            this.positions[vOff + c * 3] = wx;
            this.positions[vOff + c * 3 + 1] = wy;
            this.positions[vOff + c * 3 + 2] = wz;
            if (wx < this.minPos.x) this.minPos.x = wx;
            if (wy < this.minPos.y) this.minPos.y = wy;
            if (wz < this.minPos.z) this.minPos.z = wz;
            if (wx > this.maxPos.x) this.maxPos.x = wx;
            if (wy > this.maxPos.y) this.maxPos.y = wy;
            if (wz > this.maxPos.z) this.maxPos.z = wz;

            const ci = cOff + c * 4;
            this.colors[ci] = r;
            this.colors[ci + 1] = g;
            this.colors[ci + 2] = b;
            this.colors[ci + 3] = alpha;
        }
        this.count++;
    }

    /** Horizontal ground quad on Y plane, matching placeGroundShadow / placeQuad(rotX=-90, rotY=180). */
    pushGround(x: number, y: number, z: number, w: number, h: number, hex: string, alpha = 1) {
        if (this.count >= this.maxQuads) return;
        const [r, g, b] = parseHexRgb01(hex);
        const qPos = BASE_QUAD.positions;
        const vOff = this.count * 12;
        const cOff = this.count * 16;
        for (let c = 0; c < 4; c++) {
            const bx = qPos[c * 3];
            const by = qPos[c * 3 + 1];
            const wx = x - bx * w;
            const wy = y;
            const wz = z - by * h;
            this.positions[vOff + c * 3] = wx;
            this.positions[vOff + c * 3 + 1] = wy;
            this.positions[vOff + c * 3 + 2] = wz;
            if (wx < this.minPos.x) this.minPos.x = wx;
            if (wy < this.minPos.y) this.minPos.y = wy;
            if (wz < this.minPos.z) this.minPos.z = wz;
            if (wx > this.maxPos.x) this.maxPos.x = wx;
            if (wy > this.maxPos.y) this.maxPos.y = wy;
            if (wz > this.maxPos.z) this.maxPos.z = wz;

            const ci = cOff + c * 4;
            this.colors[ci] = r;
            this.colors[ci + 1] = g;
            this.colors[ci + 2] = b;
            this.colors[ci + 3] = alpha;
        }
        this.count++;
    }

    flush() {
        if (this.count <= 0) {
            if (this.node.active) this.node.active = false;
            return;
        }
        if (!this.node.active) this.node.active = true;
        const n = this.count;
        this.mesh.updateSubMesh(0, {
            positions: this.positions.subarray(0, n * 12),
            normals: this.normals.subarray(0, n * 12),
            uvs: this.uvs.subarray(0, n * 8),
            colors: this.colors.subarray(0, n * 16),
            indices16: this.indices.subarray(0, n * 6),
            minPos: this.minPos,
            maxPos: this.maxPos,
        });
        this.renderer.onGeometryChanged();
    }
}

function laneX(lane: number): number {
    const t = Math.max(0, Math.min(2, lane));
    const i = Math.min(2, Math.floor(t));
    const f = t - i;
    const a = LANE_X[i];
    const b = LANE_X[Math.min(2, i + 1)];
    return a + (b - a) * f;
}

export class CombatTrack3D {
    private sceneNode: Node;
    private root: Node;
    private camNode: Node;
    private camera: Camera;
    private uiRoot: Node;
    private activeTheme: TunnelThemeId = 'blue';
    private atmosphereTheme: TunnelThemeId | null = null;
    private themeMeshCache = new Map<TunnelThemeId, ThemeTunnelMeshes>();
    private quadMesh: Mesh | null = null;
    private boxMesh: Mesh | null = null;
    private voxelMeshes: {
        crate0?: Mesh;
        crate1?: Mesh;
        crate2?: Mesh;
        crateGlow0?: Mesh;
        crateGlow1?: Mesh;
        crateGlow2?: Mesh;
        shot?: Mesh;
        gatePedestal?: Mesh;
        gateAdd?: Mesh;
        gateSub?: Mesh;
        gateMul?: Mesh;
        gateDiv?: Mesh;
        gateGlowAdd?: Mesh;
        gateGlowSub?: Mesh;
        gateGlowMul?: Mesh;
        gateGlowDiv?: Mesh;
    } = {};
    private pixelQuality: PixelQuality = DEFAULT_PIXEL_QUALITY;
    private heroModelVersion: HeroModelVersion = 'test';
    private heroMeshCache = new Map<string, Mesh>();
    private weaponMeshCache = new Map<string, Mesh>();
    private squirrelMeshCache = new Map<PixelQuality, Mesh>();
    private bays: TunnelBay[] = [];
    private roadSegs: RoadSeg[] = [];
    private actors = new Map<string, ActorEntry>();
    private liveSet = new Set<string>();
    private prevLiveIds: string[] = [];
    private currLiveIds: string[] = [];
    private feedbackSlots: FeedbackSlot[] = [];
    private activeFbById = new Map<number, number>();
    private seenShotKeys = new Set<number>();
    private seenDmgCells = new Set<number>();
    private bed: Node | null = null;
    private bedRenderer: MeshRenderer | null = null;
    private tunnelCeil: Node | null = null;
    private tunnelCeilRenderer: MeshRenderer | null = null;
    private shadowBatch: QuadBatch3D | null = null;
    private hpBarBatch: QuadBatch3D | null = null;
    private aggroBatch: QuadBatch3D | null = null;
    private glowBatch: QuadBatch3D | null = null;
    private sparkBatch: QuadBatch3D | null = null;
    private particleBatch: QuadBatch3D | null = null;
    private cubeBatch: CubeBatch3D | null = null;
    private colorMats = new Map<string, Material>();
    private spriteMats = new Map<string, Material>();
    private texMats = new Map<string, Material>();
    private vertexMats = new Map<string, Material>();
    private texturedVertexMats = new Map<string, Material>();
    private addVertexMats = new Map<string, Material>();
    private staticAddQuadMats = new Map<string, Material>();
    private scrollAddMats = new Map<string, { mat: Material; updatedClock: number }>();
    private pixelTexs: Partial<Record<CombatPixelKey, Texture2D>> = {};
    private readonly tmpLookAt = new Vec3();
    private readonly tmpWorld = new Vec3();
    private readonly tmpUi = new Vec3();
    private readonly tmpTop = new Vec3();
    private readonly tmpTiling = new Vec4();
    private readonly tmpScale = new Vec3();
    private readonly tmpQuatPitch = new Quat();
    private readonly tmpQuatYaw = new Quat();
    private readonly tmpQuatRoll = new Quat();
    private readonly tmpQuatOut = new Quat();
    private ready = false;

    constructor(scene: Node, uiRoot: Node) {
        this.sceneNode = scene;
        this.uiRoot = uiRoot;
        this.root = new Node('CombatTrack3D');
        this.root.layer = Layers.Enum.DEFAULT;
        scene.addChild(this.root);

        this.camNode = new Node('TrackCamera');
        this.camNode.layer = Layers.Enum.DEFAULT;
        this.root.addChild(this.camNode);
        this.camera = this.camNode.addComponent(Camera);
        this.camera.projection = Camera.ProjectionType.PERSPECTIVE;
        this.camera.fov = 46;
        this.camera.near = 0.08;
        this.camera.far = 65;
        this.camera.clearFlags = Camera.ClearFlag.SOLID_COLOR;
        this.camera.clearColor = TUNNEL_CLEAR_COLOR.clone();
        this.camera.visibility = Layers.Enum.DEFAULT;
        this.camera.priority = 0;

        this.enableSceneFog(scene);

        const uiCam = scene.getChildByName('UI Camera')?.getComponent(Camera);
        if (uiCam) {
            uiCam.clearFlags = Camera.ClearFlag.DEPTH_ONLY;
            uiCam.priority = 10;
        }

        try {
            this.quadMesh = utils.createMesh(BASE_QUAD);
            this.boxMesh = utils.createMesh(primitives.box({ width: 1, height: 1, length: 1 }));
            this.initPixelTextures();
            this.initVoxelMeshes();
            this.initQuadBatches();
            this.ready = true;
        } catch (err) {
            console.error('CombatTrack3D mesh init failed', err);
        }

        if (this.ready) {
            this.buildRoad();
            this.buildTunnel();
        }
    }

    isReady(): boolean {
        return this.ready;
    }

    setVisible(on: boolean) {
        this.root.active = on && this.ready;
    }

    private getThemeMeshes(theme: TunnelThemeId): ThemeTunnelMeshes {
        let cached = this.themeMeshCache.get(theme);
        if (cached) return cached;

        const roadRowGeo = buildRoadSegGeometry(theme);
        const platSegGeo = buildPlatformSegGeometry(theme);
        const roadParts: VoxelMergePart[] = [];
        for (let r = 0; r < ROAD_CHUNK_ROWS; r++) {
            const zOff = r * ROW_Z;
            roadParts.push(
                { geo: roadRowGeo, x: 0, y: 0, z: zOff, rotYDeg: 0 },
                { geo: platSegGeo, x: 3.28, y: 0.06, z: zOff, rotYDeg: 0 },
                { geo: platSegGeo, x: -3.28, y: 0.06, z: zOff + ROW_Z, rotYDeg: 180 },
            );
        }
        const roadChunk = this.toMesh(bakeRoadChunkLighting(mergeVoxelGeometries(roadParts), theme));

        const wallGeo = buildWallBayGeometry(theme);
        const archGeo = buildArchBayGeometry(theme);
        const wallLanternGeo = buildWallLanternGeometry(theme);
        const propAGeo = buildThemePropGeometry(theme, false);
        const propBGeo = buildThemePropGeometry(theme, true);
        const coralZ = BAY_LEN * 0.48;

        const bayEven = this.toMesh(bakeTunnelBayLighting(mergeVoxelGeometries([
            { geo: wallGeo, x: 4.95, y: 0, z: 0, rotYDeg: 0 },
            { geo: wallGeo, x: -4.95, y: 0, z: BAY_LEN, rotYDeg: 180 },
            { geo: archGeo, x: 0, y: 0, z: 0, rotYDeg: 0 },
            { geo: wallLanternGeo, x: 4.20, y: 2.24, z: 0, rotYDeg: 0 },
            { geo: wallLanternGeo, x: -4.20, y: 2.24, z: 0, rotYDeg: 180 },
            { geo: propAGeo, x: 3.82, y: PLATFORM_TOP_Y + 0.03, z: coralZ, rotYDeg: -30, scale: 1.08 },
            { geo: propBGeo, x: -3.82, y: PLATFORM_TOP_Y + 0.03, z: coralZ, rotYDeg: 20, scale: 1.08 },
        ]), { bayLen: BAY_LEN, coralZ, leftCoralRose: false, theme }));

        const bayOdd = this.toMesh(bakeTunnelBayLighting(mergeVoxelGeometries([
            { geo: wallGeo, x: 4.95, y: 0, z: 0, rotYDeg: 0 },
            { geo: wallGeo, x: -4.95, y: 0, z: BAY_LEN, rotYDeg: 180 },
            { geo: archGeo, x: 0, y: 0, z: 0, rotYDeg: 0 },
            { geo: wallLanternGeo, x: 4.20, y: 2.24, z: 0, rotYDeg: 0 },
            { geo: wallLanternGeo, x: -4.20, y: 2.24, z: 0, rotYDeg: 180 },
            { geo: propBGeo, x: 3.82, y: PLATFORM_TOP_Y + 0.03, z: coralZ, rotYDeg: 28, scale: 1.08 },
            { geo: propAGeo, x: -3.82, y: PLATFORM_TOP_Y + 0.03, z: coralZ, rotYDeg: -12, scale: 1.08 },
        ]), { bayLen: BAY_LEN, coralZ, leftCoralRose: true, theme }));

        const exitGate = this.toMesh(buildExitGateGeometry(theme));
        cached = { roadChunk, bayEven, bayOdd, exitGate };
        this.themeMeshCache.set(theme, cached);
        return cached;
    }

    private applyAtmosphere(stage: number) {
        const theme = getStageTheme(Math.max(1, Math.floor(stage || 1))).sceneTheme;
        if (theme === this.atmosphereTheme) return;
        this.atmosphereTheme = theme;
        this.activeTheme = theme;

        const vis = TUNNEL_THEME_VISUALS[theme];
        const meshes = this.getThemeMeshes(theme);
        const color = new Color().fromHEX(vis.atmosphereHex);
        this.camera.clearColor = color.clone();
        const fog = (this.sceneNode as unknown as Scene | null)?.globals?.fog;
        if (fog) fog.fogColor = color.clone();
        if (this.bedRenderer) {
            this.bedRenderer.material = this.colorMat(vis.atmosphereHex);
        }
        if (this.tunnelCeilRenderer) {
            const ceilTex = this.pixelTexs[vis.ceilingTexKey] ?? this.pixelTexs.tunnelCeiling!;
            this.tunnelCeilRenderer.material = this.tiledMat(`tunnel-ceil-${theme}`, ceilTex, 4, 2 * TUNNEL_SEGS);
        }
        const bayMat = this.texturedVertexMat('stone', this.pixelTexs.stoneDetail!, vis.tunnelTintHex);
        for (let i = 0; i < this.bays.length; i++) {
            const targetMesh = i % 2 === 0 ? meshes.bayEven : meshes.bayOdd;
            if (this.bays[i].renderer.mesh !== targetMesh) {
                this.bays[i].renderer.mesh = targetMesh;
            }
            if (this.bays[i].renderer.sharedMaterial !== bayMat) {
                this.bays[i].renderer.material = bayMat;
            }
        }
        const roadMat = this.texturedVertexMat('road', this.pixelTexs.roadDetail!, vis.tunnelTintHex);
        for (let i = 0; i < this.roadSegs.length; i++) {
            if (this.roadSegs[i].renderer.mesh !== meshes.roadChunk) {
                this.roadSegs[i].renderer.mesh = meshes.roadChunk;
            }
            if (this.roadSegs[i].renderer.sharedMaterial !== roadMat) {
                this.roadSegs[i].renderer.material = roadMat;
            }
        }
    }

    private beginBatches() {
        this.liveSet.clear();
        this.currLiveIds.length = 0;
        this.shadowBatch?.begin();
        this.hpBarBatch?.begin();
        this.aggroBatch?.begin();
        this.glowBatch?.begin();
        this.sparkBatch?.begin();
        this.particleBatch?.begin();
        this.cubeBatch?.begin();
    }

    private endBatches() {
        this.shadowBatch?.flush();
        this.hpBarBatch?.flush();
        this.aggroBatch?.flush();
        this.glowBatch?.flush();
        this.sparkBatch?.flush();
        this.particleBatch?.flush();
        this.cubeBatch?.flush();

        for (let i = 0; i < this.prevLiveIds.length; i++) {
            const id = this.prevLiveIds[i];
            if (this.liveSet.has(id)) continue;
            const actor = this.actors.get(id);
            if (!actor) continue;
            actor.node.active = false;
            if (actor.label) actor.label.node.active = false;
        }
        const swap = this.prevLiveIds;
        this.prevLiveIds = this.currLiveIds;
        this.currLiveIds = swap;
    }

    private markLive(id: string) {
        if (!this.liveSet.has(id)) {
            this.liveSet.add(id);
            this.currLiveIds.push(id);
        }
    }

    sync(model: ZombieGateModel, frames: ArtFrames) {
        if (!this.ready) return;
        const show = model.phase === 'playing' || model.phase === 'intro'
            || model.phase === 'won' || model.phase === 'lost' || model.phase === 'ready';
        this.root.active = show;
        if (!show) {
            this.hideAllFeedbackSlots();
            return;
        }

        this.applyAtmosphere(model.stage || 1);
        const playing = model.phase === 'playing';
        const px = laneX(model.displayCol);
        const camX = px * 0.64;
        const speedBoost = Math.max(0, model.speedMultiplier - 1);
        const popFov = model.squadPopTimer > 0 ? 1.8 * Math.min(1, model.squadPopTimer / 0.36) : 0;
        const wpFov = model.weaponFx ? 3.2 * Math.sin(Math.min(1, (1 - model.weaponFx.timer / Math.max(1e-4, model.weaponFx.maxTimer)) / 0.45) * Math.PI) : 0;
        const hurtFov = model.squadHurtTimer > 0 ? -1.8 * Math.min(1, model.squadHurtTimer / 0.34) : 0;
        const targetFov = 46 + Math.min(7, speedBoost * 6.5)
            + (model.shieldTimer > 0 ? 4 : 0)
            + (model.feverActive ? 2.4 : 0)
            + popFov + wpFov + hurtFov;
        if (Math.abs(this.camera.fov - targetFov) > 0.02) this.camera.fov = targetFov;
        const shakeAmp = Math.max(
            model.impact * 0.16,
            model.cameraShake * 0.20,
            model.waveFxTimer > 0.35 ? 0.12 : 0,
        );
        const shakeX = shakeAmp > 0 ? Math.sin(model.clock * 46) * shakeAmp : 0;
        const shakeY = shakeAmp > 0 ? Math.cos(model.clock * 54) * shakeAmp * 0.7 : 0;
        const camBob = playing ? Math.sin(model.clock * (10 + speedBoost * 4)) * 0.025 : 0;
        this.camNode.setPosition(camX + shakeX, 3.88 + camBob + shakeY, -7.35);
        this.tmpLookAt.set(camX * 0.78, 0.75, 14.5);
        this.camNode.lookAt(this.tmpLookAt);

        this.layoutRoad(model.playerY);
        this.layoutTunnel(model.playerY);

        this.beginBatches();
        this.syncTunnelPropsAt(model.clock, model.playerY);
        this.syncTrackMarkers(model);
        this.syncSquad(model, px, frames);
        this.syncGates(model);
        this.syncCrates(model);
        this.syncEnemies(model);
        this.syncDeadEnemies(model);
        this.syncEnemyProjectiles(model);
        this.syncSkillFx(model, px);
        this.syncShockwaves(model);
        this.syncCombatFx(model);
        this.syncParticles(model);
        this.syncVoxelDebris(model);
        this.syncAmbientMotesAt(model.clock);
        this.syncFeedback(model);
        this.endBatches();
    }

    syncShowcase(clock: number, state: OutOfMatchShowcaseState, frames: ArtFrames) {
        if (!this.ready) return;
        this.root.active = true;
        this.hideAllFeedbackSlots();
        this.applyAtmosphere(state.stage || 1);

        const page = state.page;
        const isHeroTurntable = page === 'hero-detail' || (page === 'heroes' && (!state.heroTab || state.heroTab === 'roster'));
        const isWeaponTurntable = page === 'weapon-detail' || page === 'weapons' || page === 'armory' || (page === 'heroes' && state.heroTab === 'armory');
        const isStaticVista = page === 'lobby' || isHeroTurntable || isWeaponTurntable || page === 'results';
        const virtualPlayerY = isStaticVista ? 0 : clock * 0.65;

        const fx = (isHeroTurntable || isWeaponTurntable) ? state.upgradeFx : null;
        const fxT = fx ? Math.max(0, Math.min(1, fx.elapsed / Math.max(0.25, fx.duration))) : 1;
        const fxActive = Boolean(fx && fxT < 1);
        const fxAwaken = Boolean(fx && (fx.kind === 'hero-awaken' || fx.kind === 'weapon-awaken'));

        this.layoutRoad(virtualPlayerY);
        this.layoutTunnel(virtualPlayerY);

        if (page === 'lobby') {
            this.camNode.setPosition(Math.sin(clock * 0.65) * 0.28, 2.20 + Math.sin(clock * 1.3) * 0.03, -5.2);
            this.tmpLookAt.set(0, 0.25, 4.0);
            this.camNode.lookAt(this.tmpLookAt);
        } else if (isHeroTurntable || isWeaponTurntable) {
            const shakeEnv = fxActive ? Math.max(0, 1 - fxT / 0.34) : 0;
            const shakeAmp = shakeEnv * shakeEnv * (fxAwaken ? 0.26 : 0.16);
            const sx = shakeAmp > 0.002 ? Math.sin(clock * 64) * shakeAmp : 0;
            const sy = shakeAmp > 0.002 ? Math.cos(clock * 73) * shakeAmp * 0.72 : 0;
            const zoomPunch = fxActive ? Math.sin(Math.min(1, fxT / 0.45) * Math.PI) * (fxAwaken ? 0.42 : 0.26) : 0;
            this.camNode.setPosition(sx, 2.02 + sy, -4.45 + zoomPunch);
            this.tmpLookAt.set(0, 0.34 + zoomPunch * 0.22, 4.0);
            this.camNode.lookAt(this.tmpLookAt);
        } else if (page === 'results') {
            this.camNode.setPosition(Math.sin(clock * 0.8) * 0.30, 2.15, -5.2);
            this.tmpLookAt.set(0, -0.95, 3.5);
            this.camNode.lookAt(this.tmpLookAt);
        } else {
            this.camNode.setPosition(Math.sin(clock * 0.45) * 0.28, 3.4, -6.8);
            this.tmpLookAt.set(0, 1.15, 13.0);
            this.camNode.lookAt(this.tmpLookAt);
        }

        this.beginBatches();
        this.syncTunnelPropsAt(clock, virtualPlayerY);
        this.syncAmbientMotesAt(clock);

        const heroKey = state.heroId || state.heroAsset || 'fish';
        const equippedWDef = getArmoryDef(state.weaponId ?? state.equippedWeaponTier);
        const previewWDef = getArmoryDef(state.previewWeaponId ?? state.weaponId ?? state.equippedWeaponTier);
        const glowTex = this.pixelTexs.lampGlow!;

        const emitShowcaseUpgrade3dFx = (accent: string) => {
            if (!fx || !fxActive) return;
            const primary = fxAwaken ? '#e0aaff' : accent;
            const secondary = fxAwaken ? '#00f0ff' : '#ffd866';
            const tertiary = fxAwaken ? '#ff4da6' : '#ffffff';
            const beamFade = fxT < 0.14 ? fxT / 0.14 : Math.pow(1 - (fxT - 0.14) / 0.86, 1.35);

            // Towering additive 3D light pillar & blazing pedestal burst
            if (beamFade > 0.02) {
                const pw = (fxAwaken ? 3.2 : 2.5) * (0.65 + beamFade * 0.55);
                this.glowBatch?.pushUpright(0, 1.9, 4.15, pw, 5.4, primary, beamFade * 0.72);
                this.glowBatch?.pushUpright(0, 1.8, 4.10, pw * 0.52, 5.0, secondary, beamFade * 0.84);
                this.glowBatch?.pushUpright(0, 1.6, 4.05, pw * 0.26, 4.4, '#ffffff', beamFade * 0.90);
                this.glowBatch?.pushUpright(0, ROAD_TOP_Y + 0.55, 3.9, pw * 1.45, pw * 0.85, primary, beamFade * 0.65);
            }

            // 3D tumbling voxel celebration shards erupting outward + double-helix rising cubes
            const burst = fx.burstId || 1;
            const debrisCount = fxAwaken ? 44 : 30;
            for (let i = 0; i < debrisCount; i++) {
                const s1 = Math.sin(burst * 91 + i * 17.3) * 43758.5453;
                const h1 = s1 - Math.floor(s1);
                const s2 = Math.sin(burst * 37 + i * 29.1) * 43758.5453;
                const h2 = s2 - Math.floor(s2);
                const ang = (i / debrisCount) * Math.PI * 2 + (h1 - 0.5) * 0.45;
                const speed = (fxAwaken ? 2.1 : 1.65) + h2 * 2.2;
                const drag = 1 - Math.pow(1 - fxT, 2.1);
                const dx = Math.cos(ang) * speed * drag;
                const dz = Math.sin(ang) * speed * 0.65 * drag;
                const dy = ROAD_TOP_Y + 0.65 + (1.6 + h1 * 1.9) * fxT - 2.3 * fxT * fxT;
                const size = Math.max(0.03, (1 - fxT) * (fxAwaken ? 0.20 : 0.15) * (0.7 + h2 * 0.6));
                const col = i % 4 === 0 ? '#ffffff' : i % 4 === 1 ? primary : i % 4 === 2 ? secondary : tertiary;
                if (dy > ROAD_TOP_Y) {
                    this.cubeBatch?.pushCube(
                        dx,
                        dy,
                        4.0 + dz,
                        size,
                        fx.elapsed * 320 + i * 45,
                        fx.elapsed * 260 + i * 71,
                        fx.elapsed * 210 + i * 33,
                        col,
                    );
                }
            }

            // Spiraling rising 3D energy sparks encircling the model
            const helixCount = fxAwaken ? 18 : 12;
            for (let i = 0; i < helixCount; i++) {
                const phase = (fxT * 1.45 + i / helixCount) % 1;
                const theta = phase * Math.PI * 5.0 + (i % 2 === 0 ? 0 : Math.PI) + fx.elapsed * 4.0;
                const rad = (1.35 - phase * 0.72) * (fxAwaken ? 1.15 : 1.0);
                const px = Math.cos(theta) * rad;
                const pz = 4.0 + Math.sin(theta) * rad * 0.65;
                const py = ROAD_TOP_Y + 0.15 + phase * 2.85;
                const sz = (1 - fxT * 0.75) * (fxAwaken ? 0.34 : 0.26);
                const col = i % 2 === 0 ? secondary : primary;
                this.sparkBatch?.pushUpright(px, py, pz, sz, sz, col, (1 - fxT * 0.7) * 0.95);
            }
        };

        if (isHeroTurntable) {
            const previewKey = state.previewHeroId || heroKey;
            const yaw = state.previewYaw ?? (18 + Math.sin(clock * 0.9) * 16);
            const jumpArc = fxActive ? Math.sin(Math.min(1, fxT / 0.58) * Math.PI) * (fxAwaken ? 0.72 : 0.46) : 0;
            const scalePop = fxActive ? 1 + Math.sin(Math.min(1, fxT / 0.36) * Math.PI) * (fxAwaken ? 0.36 : 0.24) : 1;
            const bob = Math.abs(Math.sin(clock * 2.2)) * 0.04 + jumpArc;
            this.pushShadow(0, ROAD_TOP_Y + 0.006, 4.0, Math.max(0.85, 1.65 - jumpArc * 0.7), Math.max(0.45, 0.80 - jumpArc * 0.35));
            const padMul = fxActive ? 1 + Math.sin(Math.min(1, fxT / 0.5) * Math.PI) * 0.65 : 1;
            this.placeQuad(
                'show-hero-pad', 0, ROAD_TOP_Y + 0.012, 4.0,
                2.45 * padMul, 1.38 * padMul, glowTex,
                fxActive ? (fxAwaken ? '#e0aaff' : '#ffe566') : '#64f5ec',
                false, undefined, -90,
            );
            this.placeHeroActor(
                'player', previewKey, frames,
                0, ROAD_TOP_Y + 0.02 + bob, 4.0,
                1.42 * scalePop, 0, yaw, 0, false,
            );
            emitShowcaseUpgrade3dFx(fx?.accent || '#64f5ec');
        } else if (isWeaponTurntable) {
            const yaw = state.previewYaw ?? (18 + Math.sin(clock * 0.9) * 18);
            const jumpArc = fxActive ? Math.sin(Math.min(1, fxT / 0.58) * Math.PI) * (fxAwaken ? 0.68 : 0.44) : 0;
            const scalePop = fxActive ? 1 + Math.sin(Math.min(1, fxT / 0.36) * Math.PI) * (fxAwaken ? 0.38 : 0.26) : 1;
            const bob = Math.sin(clock * 2.4) * 0.05 + jumpArc;
            this.pushShadow(0, ROAD_TOP_Y + 0.006, 4.0, Math.max(1.0, 1.95 - jumpArc * 0.7), Math.max(0.48, 0.88 - jumpArc * 0.35));
            const padMul = fxActive ? 1 + Math.sin(Math.min(1, fxT / 0.5) * Math.PI) * 0.65 : 1;
            this.placeQuad(
                'show-wp-pad', 0, ROAD_TOP_Y + 0.012, 4.0,
                2.75 * padMul, 1.48 * padMul, glowTex,
                fxActive ? (fxAwaken ? '#e0aaff' : '#ffe566') : previewWDef.color,
                false, undefined, -90,
            );
            const ws = 1.62 * scalePop;
            this.placeVoxelMesh(
                'show-weapon-main', this.weaponVoxelMesh(previewWDef.id),
                0, ROAD_TOP_Y + 0.34 + bob, 4.0,
                ws, ws, ws,
                8, yaw, -10,
                '#ffffff', false,
            );
            emitShowcaseUpgrade3dFx(fx?.accent || previewWDef.color);
        } else if (page === 'lobby') {
            for (let lane = 0; lane < 3; lane++) {
                this.placeQuad(
                    `start-mark-${lane}`, LANE_X[lane], ROAD_TOP_Y + 0.01, 5.8, 1.85, 0.34,
                    this.pixelTexs.startLine!, '#ffffff', false, '#e2b657', -90,
                );
            }
            const bob = Math.abs(Math.sin(clock * 2.4)) * 0.05;
            const heroYaw = Math.sin(clock * 1.5) * 14;
            this.pushShadow(0, ROAD_TOP_Y + 0.006, 4.0, 1.4, 0.68);
            this.placeQuad('show-hero-pad', 0, ROAD_TOP_Y + 0.012, 4.0, 2.2, 1.25, glowTex, '#ffe566', false, undefined, -90);
            this.placeHeroActor(
                'player', heroKey, frames,
                0, ROAD_TOP_Y + 0.01 + bob, 4.0,
                1.22, 0, heroYaw, 0, false,
            );
            this.placeVoxelMesh(
                'player-weapon', this.weaponVoxelMesh(equippedWDef.id),
                -0.62, ROAD_TOP_Y + 0.38 + bob, 3.82,
                0.62, 0.62, 0.62,
                10, heroYaw - 32, -12,
                '#ffffff', false,
            );
            const followers = Math.min(4, Math.max(0, (state.initialUnits || 1) - 1));
            for (let i = 0; i < followers; i++) {
                const spot = SQUAD_OFFSETS[i];
                const fx = spot[0] * 1.1;
                const fz = 4.0 + spot[1] * 0.9;
                const fBob = Math.abs(Math.sin(clock * 2.4 + (i + 1) * 0.8)) * 0.04;
                this.pushShadow(fx, ROAD_TOP_Y + 0.006, fz, 0.62, 0.32);
                this.placeHeroActor(
                    `squad-${i}`, heroKey, frames,
                    fx, ROAD_TOP_Y + 0.01 + fBob, fz,
                    0.60, 0, Math.sin(clock * 1.5 + i * 0.4) * 12, 0, true,
                );
            }
            const wpBob = Math.sin(clock * 2.6) * 0.06;
            this.pushShadow(1.68, ROAD_TOP_Y + 0.006, 4.4, 1.32, 0.76);
            this.placeQuad('show-wp-aura', 1.68, ROAD_TOP_Y + 0.014, 4.4, 1.85, 1.05, glowTex, equippedWDef.color, false, undefined, -90);
            this.placeVoxelMesh(
                'show-crate-weapon', this.weaponVoxelMesh(equippedWDef.id),
                1.68, ROAD_TOP_Y + 0.32 + wpBob, 4.4,
                0.92, 0.92, 0.92,
                8, clock * 38, -12,
                '#ffffff', false,
            );

            const showGates: Array<{ id: string; lane: number; kind: VoxelGateKind }> = [
                { id: 'show-gate-l', lane: 0, kind: 'add' },
                { id: 'show-gate-r', lane: 2, kind: 'mul' },
            ];
            for (const g of showGates) {
                const gx = LANE_X[g.lane];
                const gz = 13.0;
                this.placeGateFx(g.id, g.kind, gx, gz, clock, false, false, false);
            }
            if (state.stage >= 5 && state.stage % 5 === 0) {
                const pulse = 1 + Math.sin(clock * 4) * 0.04;
                const vis = TUNNEL_THEME_VISUALS[this.activeTheme];
                const exitMesh = this.getThemeMeshes(this.activeTheme).exitGate;
                this.glowBatch?.pushUpright(0, 2.0, 26.35, 5.8 * pulse, 4.4 * pulse, vis.exitPortalGlowHex, 0.55);
                this.placeVoxelMesh('exit-portal', exitMesh, 0, ROAD_TOP_Y + 0.05, 26, 1, 1, 1, 0, 0, 0, '#ffffff', false);
            }
        } else if (page === 'results') {
            if (state.result === 'won') {
                const pulse = 1 + Math.sin(clock * 4) * 0.05;
                const vis = TUNNEL_THEME_VISUALS[this.activeTheme];
                const exitMesh = this.getThemeMeshes(this.activeTheme).exitGate;
                this.glowBatch?.pushUpright(0, 2.0, 9.85, 5.8 * pulse, 4.4 * pulse, vis.exitPortalGlowHex, 0.55);
                this.placeVoxelMesh('exit-portal', exitMesh, 0, ROAD_TOP_Y + 0.05, 9.5, 1, 1, 1, 0, 0, 0, '#ffffff', false);
                const joyBob = Math.abs(Math.sin(clock * 5.2)) * 0.16;
                this.pushShadow(0, ROAD_TOP_Y + 0.006, 5.4, 1.32 - joyBob * 1.2, 0.62);
                this.placeHeroActor(
                    'player', heroKey, frames,
                    0, ROAD_TOP_Y + 0.01 + joyBob, 5.4,
                    1.15, 0, Math.sin(clock * 3.5) * 16, 0, false,
                );
                this.placeVoxelMesh(
                    'player-weapon', this.weaponVoxelMesh(equippedWDef.id),
                    -0.56, ROAD_TOP_Y + 0.34 + joyBob, 5.24,
                    0.58, 0.58, 0.58,
                    8, Math.sin(clock * 3.5) * 16 - 32, -14,
                    '#ffffff', false,
                );
                for (let i = 0; i < 2; i++) {
                    const spot = SQUAD_OFFSETS[i];
                    const fx = spot[0] * 1.25;
                    const fz = 5.4 + spot[1] * 0.9;
                    const fBob = Math.abs(Math.sin(clock * 5.2 + (i + 1) * 0.7)) * 0.11;
                    this.pushShadow(fx, ROAD_TOP_Y + 0.006, fz, 0.6, 0.3);
                    this.placeHeroActor(
                        `squad-${i}`, heroKey, frames,
                        fx, ROAD_TOP_Y + 0.01 + fBob, fz,
                        0.58, 0, Math.sin(clock * 3.5 + i) * 14, 0, true,
                    );
                }
            } else {
                this.pushShadow(0, ROAD_TOP_Y + 0.006, 5.2, 1.25, 0.58);
                this.placeHeroActor(
                    'player', heroKey, frames,
                    0, ROAD_TOP_Y + 0.01, 5.2,
                    1.12, -8, 180, 0, false,
                );
            }
        }

        this.endBatches();
    }

    private enableSceneFog(sceneNode: Node) {
        const fog = (sceneNode as unknown as Scene | null)?.globals?.fog;
        if (!fog) return;
        fog.enabled = true;
        fog.type = FogInfo.FogType.LINEAR;
        fog.fogColor = TUNNEL_CLEAR_COLOR.clone();
        fog.fogStart = 14;
        fog.fogEnd = 46;
    }

    private initPixelTextures() {
        const bitmaps = getCombatPixelBitmaps();
        for (const key of Object.keys(bitmaps) as CombatPixelKey[]) {
            this.pixelTexs[key] = this.bitmapToTexture(key, bitmaps[key]);
        }
    }

    private initQuadBatches() {
        this.shadowBatch = new QuadBatch3D(
            this.root,
            'BatchShadows',
            this.batchedSpriteMat('batch-shadow', this.pixelTexs.shadow!, false),
            256,
        );
        this.hpBarBatch = new QuadBatch3D(
            this.root,
            'BatchHpBars',
            this.batchedFlatColorMat(),
            256,
        );
        this.aggroBatch = new QuadBatch3D(
            this.root,
            'BatchAggro',
            this.batchedSpriteMat('batch-aggro', this.pixelTexs.aggro!, false),
            160,
        );
        this.glowBatch = new QuadBatch3D(
            this.root,
            'BatchGlows',
            this.batchedAdditiveSpriteMat('batch-glow-add', this.pixelTexs.lampGlow!),
            160,
        );
        this.sparkBatch = new QuadBatch3D(
            this.root,
            'BatchSparks',
            this.batchedSpriteMat('batch-spark', this.pixelTexs.spark!, false),
            96,
        );
        this.particleBatch = new QuadBatch3D(
            this.root,
            'BatchParticles',
            this.batchedFlatColorMat(),
            160,
        );
        this.cubeBatch = new CubeBatch3D(
            this.root,
            'BatchVoxelDebris',
            this.batchedFlatColorMat(),
            220,
        );
    }

    private initVoxelMeshes() {
        this.getThemeMeshes('blue');

        this.voxelMeshes.crate0 = this.toMesh(buildCrateGeometry(0));
        this.voxelMeshes.crate1 = this.toMesh(buildCrateGeometry(1));
        this.voxelMeshes.crate2 = this.toMesh(buildCrateGeometry(2));
        this.voxelMeshes.crateGlow0 = this.toMesh(buildCrateGlowGeometry(0));
        this.voxelMeshes.crateGlow1 = this.toMesh(buildCrateGlowGeometry(1));
        this.voxelMeshes.crateGlow2 = this.toMesh(buildCrateGlowGeometry(2));
        this.voxelMeshes.shot = this.toMesh(buildShotGeometry());
        this.voxelMeshes.gatePedestal = this.toMesh(buildGatePedestalGeometry());
        this.voxelMeshes.gateAdd = this.toMesh(buildGateArchGeometry('add'));
        this.voxelMeshes.gateSub = this.toMesh(buildGateArchGeometry('sub'));
        this.voxelMeshes.gateMul = this.toMesh(buildGateArchGeometry('mul'));
        this.voxelMeshes.gateDiv = this.toMesh(buildGateArchGeometry('div'));
        this.voxelMeshes.gateGlowAdd = this.toMesh(buildGateGlowGeometry('add'));
        this.voxelMeshes.gateGlowSub = this.toMesh(buildGateGlowGeometry('sub'));
        this.voxelMeshes.gateGlowMul = this.toMesh(buildGateGlowGeometry('mul'));
        this.voxelMeshes.gateGlowDiv = this.toMesh(buildGateGlowGeometry('div'));
        this.heroVoxelMesh('fish');
        this.weaponVoxelMesh('bushaoxin');
        this.squirrelVoxelMesh();
    }

    setPixelQuality(quality: PixelQuality) {
        this.pixelQuality = quality;
    }

    getPixelQuality(): PixelQuality {
        return this.pixelQuality;
    }

    setHeroModelVersion(version: HeroModelVersion) {
        this.heroModelVersion = version === 'legacy' ? 'legacy' : 'test';
    }

    getHeroModelVersion(): HeroModelVersion {
        return this.heroModelVersion;
    }

    private toMesh(geo: VoxelGeometryData): Mesh {
        return utils.createMesh({
            positions: geo.positions,
            normals: geo.normals,
            uvs: geo.uvs,
            colors: geo.colors,
            indices: geo.indices,
            minPos: geo.minPos,
            maxPos: geo.maxPos,
        });
    }

    private bitmapToTexture(name: CombatPixelKey, bmp: PixelBitmap): Texture2D {
        const tex = new Texture2D(name);
        tex.reset({
            width: bmp.width,
            height: bmp.height,
            format: Texture2D.PixelFormat.RGBA8888,
        });
        const filter = LINEAR_FILTER_TEXTURES.has(name) ? Texture2D.Filter.LINEAR : Texture2D.Filter.NEAREST;
        const wrap = CLAMP_WRAP_TEXTURES.has(name) ? Texture2D.WrapMode.CLAMP_TO_EDGE : Texture2D.WrapMode.REPEAT;
        tex.setFilters(filter, filter);
        tex.setWrapMode(wrap, wrap);
        tex.uploadData(bmp.data);
        return tex;
    }

    private buildRoad() {
        const bed = new Node('road-bed');
        bed.layer = Layers.Enum.DEFAULT;
        this.root.addChild(bed);
        const bedRenderer = bed.addComponent(MeshRenderer);
        bedRenderer.mesh = utils.createMesh(primitives.plane({
            width: LANE_SPAN * 3 + 4.4,
            length: ROW_Z * ROAD_ROWS,
            widthSegments: 1,
            lengthSegments: 1,
        }));
        bedRenderer.material = this.colorMat(TUNNEL_THEME_VISUALS.blue.atmosphereHex);
        this.bed = bed;
        this.bedRenderer = bedRenderer;

        const blueMeshes = this.getThemeMeshes('blue');
        const roadMat = this.texturedVertexMat('road', this.pixelTexs.roadDetail!, '#ffffff');
        for (let i = 0; i < ROAD_CHUNKS; i++) {
            const seg = new Node(`road-chunk-${i}`);
            seg.layer = Layers.Enum.DEFAULT;
            this.root.addChild(seg);
            const r = seg.addComponent(MeshRenderer);
            r.mesh = blueMeshes.roadChunk;
            r.material = roadMat;
            this.roadSegs.push({ node: seg, renderer: r });
        }
    }

    private layoutRoad(playerY: number) {
        const chunkOrigin = Math.floor((playerY - 2) / ROAD_CHUNK_ROWS) * ROAD_CHUNK_ROWS;
        const zStart = (chunkOrigin - playerY) * ROW_Z;
        const span = ROW_Z * ROAD_ROWS;
        this.bed?.setPosition(0, -0.02, zStart + span * 0.5);
        for (let i = 0; i < ROAD_CHUNKS; i++) {
            const row = chunkOrigin + i * ROAD_CHUNK_ROWS;
            const z0 = (row - playerY) * ROW_Z;
            const seg = this.roadSegs[i];
            seg.node.active = true;
            seg.node.setPosition(0, 0, z0);
        }
    }

    private buildTunnel() {
        const blueMeshes = this.getThemeMeshes('blue');
        const bayMat = this.texturedVertexMat('stone', this.pixelTexs.stoneDetail!, '#ffffff');
        const totalCeilLen = BAY_LEN * TUNNEL_SEGS;
        if (this.boxMesh) {
            const ceil = new Node('tunnel-ceil');
            ceil.layer = Layers.Enum.DEFAULT;
            this.root.addChild(ceil);
            ceil.setScale(5.9, 0.25, totalCeilLen);
            const cr = ceil.addComponent(MeshRenderer);
            cr.mesh = this.boxMesh;
            cr.material = this.tiledMat('tunnel-ceil-blue', this.pixelTexs.tunnelCeiling!, 4, 2 * TUNNEL_SEGS);
            this.tunnelCeil = ceil;
            this.tunnelCeilRenderer = cr;
        }

        for (let i = 0; i < TUNNEL_SEGS; i++) {
            const bay = new Node(`bay-${i}`);
            bay.layer = Layers.Enum.DEFAULT;
            this.root.addChild(bay);
            const renderer = bay.addComponent(MeshRenderer);
            renderer.mesh = blueMeshes.bayEven;
            renderer.material = bayMat;
            this.bays.push({ node: bay, renderer });
        }
    }

    private layoutTunnel(playerY: number) {
        const origin = Math.floor(playerY / ARCH_EVERY) * ARCH_EVERY - ARCH_EVERY;
        const z0 = (origin - playerY) * ROW_Z;
        const themeMeshes = this.getThemeMeshes(this.activeTheme);
        this.tunnelCeil?.setPosition(0, 5.28, z0 + BAY_LEN * TUNNEL_SEGS * 0.5);
        for (let i = 0; i < this.bays.length; i++) {
            const row = origin + i * ARCH_EVERY;
            const z = (row - playerY) * ROW_Z;
            const bay = this.bays[i];
            const active = z > -8 && z < 48;
            bay.node.active = active;
            if (!active) continue;
            bay.node.setPosition(0, 0, z);
            const even = (Math.abs(Math.round(row / ARCH_EVERY)) % 2) === 0;
            const targetMesh = even ? themeMeshes.bayEven : themeMeshes.bayOdd;
            if (bay.renderer.mesh !== targetMesh) bay.renderer.mesh = targetMesh;
        }
    }

    private syncTunnelPropsAt(clock: number, playerY: number) {
        const origin = Math.floor(playerY / ARCH_EVERY) * ARCH_EVERY - ARCH_EVERY;
        const vis = TUNNEL_THEME_VISUALS[this.activeTheme];
        for (let i = 0; i < this.bays.length; i++) {
            const bay = this.bays[i];
            if (!bay.node.active) continue;
            const row = origin + i * ARCH_EVERY;
            const z = bay.node.position.z;
            if (z < -1.5 || z > 40) continue;

            const pulse = 0.93 + Math.sin(clock * 2.4 + row * 0.7) * 0.07;
            const distFade = z > 22 ? Math.max(0.15, 1 - (z - 22) / 22) : 1;
            const haloSize = 1.95 * pulse;
            const coreSize = 0.72 * pulse;
            const coralZ = z + BAY_LEN * 0.48;
            const showCoralSh = coralZ > -1.2 && coralZ < 36;
            const even = (Math.abs(Math.round(row / ARCH_EVERY)) % 2) === 0;

            // Layered themed lantern halo + crisp core (single additive draw call)
            this.glowBatch?.pushUpright(-4.20, 2.24, z - 0.16, haloSize, haloSize, vis.lanternHaloHex, 0.34 * distFade);
            this.glowBatch?.pushUpright(4.20, 2.24, z - 0.16, haloSize, haloSize, vis.lanternHaloHex, 0.34 * distFade);
            if (z < 28) {
                this.glowBatch?.pushUpright(-4.20, 2.24, z - 0.18, coreSize, coreSize, vis.lanternCoreHex, 0.54 * distFade);
                this.glowBatch?.pushUpright(4.20, 2.24, z - 0.18, coreSize, coreSize, vis.lanternCoreHex, 0.54 * distFade);
                // Soft themed light pool projected onto platform deck below each lantern
                this.glowBatch?.pushGround(-3.84, PLATFORM_TOP_Y + 0.014, z, 2.15, 2.35, vis.lanternPoolHex, 0.22 * pulse * distFade);
                this.glowBatch?.pushGround(3.84, PLATFORM_TOP_Y + 0.014, z, 2.15, 2.35, vis.lanternPoolHex, 0.22 * pulse * distFade);
            }
            if (showCoralSh) {
                this.pushShadow(-3.82, PLATFORM_TOP_Y + 0.01, coralZ, 0.85, 0.48);
                this.pushShadow(3.82, PLATFORM_TOP_Y + 0.01, coralZ, 0.85, 0.48);
                if (coralZ < 28) {
                    const coralPulse = 0.88 + Math.sin(clock * 1.9 + row * 1.1) * 0.12;
                    const cFade = coralZ > 18 ? Math.max(0.2, 1 - (coralZ - 18) / 14) : 1;
                    const leftHex = even ? vis.propEvenLeftHex : vis.propEvenRightHex;
                    const rightHex = even ? vis.propEvenRightHex : vis.propEvenLeftHex;
                    const glowAlpha = this.activeTheme === 'blue' ? 0.18 : 0.24;
                    this.glowBatch?.pushUpright(3.82, PLATFORM_TOP_Y + 0.52, coralZ - 0.08, 1.38, 1.18, leftHex, glowAlpha * coralPulse * cFade);
                    this.glowBatch?.pushUpright(-3.82, PLATFORM_TOP_Y + 0.52, coralZ - 0.08, 1.38, 1.18, rightHex, glowAlpha * coralPulse * cFade);
                }
            }
        }
    }

    private syncTrackMarkers(model: ZombieGateModel) {
        const vis = TUNNEL_THEME_VISUALS[this.activeTheme];
        const startZ = (2.2 - model.playerY) * ROW_Z;
        if (startZ > -2 && startZ < 34) {
            for (let lane = 0; lane < 3; lane++) {
                this.placeQuad(
                    `start-mark-${lane}`, LANE_X[lane], ROAD_TOP_Y + 0.01, startZ, 1.85, 0.34,
                    this.pixelTexs.startLine!, '#ffffff', false, vis.startLineFallbackHex, -90,
                );
            }
        }

        const finishRow = model.finishRow;
        const finishZ = (finishRow - model.playerY) * ROW_Z;
        if (finishZ > -2 && finishZ < 40) {
            const pulse = 1 + Math.sin(model.clock * 4) * 0.04;
            const exitMesh = this.getThemeMeshes(this.activeTheme).exitGate;
            this.glowBatch?.pushUpright(0, 2.0, finishZ + 0.35, 5.8 * pulse, 4.4 * pulse, vis.exitPortalGlowHex, 0.55);
            this.placeVoxelMesh(
                'exit-portal', exitMesh,
                0, ROAD_TOP_Y + 0.05, finishZ,
                1, 1, 1, 0, 0, 0,
                '#ffffff', false,
            );
        }
    }

    private canonicalHeroId(heroKey: string): string {
        switch (heroKey) {
            case 'dragon':
            case 'chatgpt-dragon':
                return 'dragon';
            case 'book':
            case 'claude-book':
                return 'book';
            case 'cat':
            case 'gemini-cat':
                return 'cat';
            case 'axe':
            case 'grok-axe':
                return 'axe';
            default:
                return 'fish';
        }
    }

    private canonicalWeaponId(weaponKey: string): string {
        switch (weaponKey) {
            case 'shaoxin':
            case 'weapon-shaoxin':
                return 'shaoxin';
            case 'hangbao':
            case 'weapon-hangbao':
                return 'hangbao';
            case 'hongwen':
            case 'weapon-hongwen':
                return 'hongwen';
            case 'dajieguo':
            case 'weapon-dajieguo':
                return 'dajieguo';
            default:
                return 'bushaoxin';
        }
    }

    private heroVoxelMesh(heroKey: string, lod = false): Mesh {
        void lod;
        const id = this.canonicalHeroId(heroKey);
        const cacheKey = `${this.heroModelVersion}:${id}@${this.pixelQuality}`;
        let mesh = this.heroMeshCache.get(cacheKey);
        if (!mesh) {
            const scale = pixelQualityScale(this.pixelQuality);
            const geo = this.heroModelVersion === 'legacy'
                ? buildHeroVoxelGeometry(id, scale)
                : buildTestHeroVoxelGeometry(id, scale);
            mesh = this.toMesh(geo);
            this.heroMeshCache.set(cacheKey, mesh);
        }
        return mesh;
    }

    private weaponVoxelMesh(weaponKey: string): Mesh {
        const id = this.canonicalWeaponId(weaponKey);
        const cacheKey = `${id}@${this.pixelQuality}`;
        let mesh = this.weaponMeshCache.get(cacheKey);
        if (!mesh) {
            mesh = this.toMesh(buildWeaponVoxelGeometry(id, pixelQualityScale(this.pixelQuality)));
            this.weaponMeshCache.set(cacheKey, mesh);
        }
        return mesh;
    }

    private squirrelVoxelMesh(): Mesh {
        let mesh = this.squirrelMeshCache.get(this.pixelQuality);
        if (!mesh) {
            mesh = this.toMesh(buildSquirrelGeometry(pixelQualityScale(this.pixelQuality)));
            this.squirrelMeshCache.set(this.pixelQuality, mesh);
        }
        return mesh;
    }

    private placeHeroActor(
        id: string,
        heroKey: string,
        frames: ArtFrames,
        x: number,
        groundY: number,
        z: number,
        scale: number,
        pitch: number,
        yaw: number,
        roll: number,
        lod: boolean,
    ) {
        void frames;
        this.placeVoxelMesh(
            id, this.heroVoxelMesh(heroKey, lod),
            x, groundY, z,
            scale, scale, scale, pitch, yaw, roll,
            '#ffffff', false,
        );
    }

    private syncSquad(model: ZombieGateModel, px: number, frames: ArtFrames) {
        const playing = model.phase === 'playing';
        const heroKey = model.heroId || model.heroAsset || 'fish';
        const tilt = playing ? Math.max(-14, Math.min(14, (model.displayCol - model.playerCol) * 18)) : 0;
        const leaderBob = playing
            ? Math.abs(Math.sin(model.clock * 10.5)) * 0.08
            : model.phase === 'won'
                ? Math.abs(Math.sin(model.clock * 6)) * 0.1
                : 0;

        let yaw = 0;
        let pitch = 0;
        let roll = 0;
        if (model.phase === 'ready') {
            yaw = Math.sin(model.clock * 2.1) * 8;
        } else if (model.phase === 'intro') {
            const turnT = 1 - Math.max(0, Math.min(1, model.introT / ZG_RULES.introDuration));
            const s = turnT * turnT * (3 - 2 * turnT);
            yaw = s * 180;
        } else if (playing) {
            yaw = 180 + tilt * 1.4;
            pitch = 5 + Math.sin(model.clock * 10.5) * 2.5;
            roll = Math.cos(model.clock * 10.5) * 2.2;
        } else if (model.phase === 'won') {
            yaw = Math.sin(model.clock * 4.5) * 14;
        } else {
            yaw = 180;
            pitch = -8;
        }

        const popScale = model.squadPopTimer > 0
            ? 1 + Math.sin(Math.min(1, model.squadPopTimer / 0.45) * Math.PI) * 0.28
            : 1;
        const hurtActive = model.squadHurtTimer > 0;
        const hurtT = hurtActive ? Math.min(1, model.squadHurtTimer / 0.38) : 0;
        const hurtShakeX = hurtActive ? Math.sin(model.clock * 72) * 0.14 * hurtT : 0;
        const hurtSquash = hurtActive ? 1 - Math.sin(hurtT * Math.PI) * 0.14 : 1;
        const actorScale = popScale * hurtSquash;
        const sqX = px + hurtShakeX;

        if (model.squadPopTimer > 0) {
            const pRatio = Math.min(1, model.squadPopTimer / 0.45);
            const ringScale = 2.6 + (1 - pRatio) * 2.1;
            const sqCol = model.weaponFx
                ? model.weaponFx.color
                : model.squadDeltaFx?.kind === 'mul'
                    ? '#45b8ff'
                    : model.squadDeltaFx?.kind === 'boss'
                        ? '#ffe566'
                        : '#3cf0ae';
            this.glowBatch?.pushGround(px, ROAD_TOP_Y + 0.018, 0.15, ringScale, ringScale * 0.65, sqCol, pRatio * 0.78);
            this.glowBatch?.pushUpright(px, 1.45, 0.18, 1.8 * (0.5 + pRatio * 0.6), 3.4, sqCol, pRatio * 0.56);
            for (let k = 0; k < 6; k++) {
                const ang = model.clock * 8 + (k / 6) * Math.PI * 2;
                const rad = 0.75 + (1 - pRatio) * 0.9;
                const sy = ROAD_TOP_Y + 0.25 + (1 - pRatio) * 1.9 + (k % 2) * 0.25;
                this.sparkBatch?.pushUpright(px + Math.cos(ang) * rad, sy, 0.15 + Math.sin(ang) * rad * 0.6, 0.26 * pRatio, 0.26 * pRatio, sqCol, pRatio * 0.9);
            }
        }
        if (hurtActive) {
            const ringScale = 2.3 + (1 - hurtT) * 1.6;
            this.glowBatch?.pushGround(sqX, ROAD_TOP_Y + 0.02, 0.15, ringScale, ringScale * 0.65, '#ff2a6d', hurtT * 0.78);
            this.glowBatch?.pushUpright(sqX, 0.95, 0.20, 2.2, 1.8, '#ff2a6d', hurtT * 0.45);
        }

        this.pushShadow(sqX, ROAD_TOP_Y + 0.006, 0.15, 1.15 - leaderBob * 1.2, 0.54);
        this.placeHeroActor(
            'player', heroKey, frames,
            sqX, ROAD_TOP_Y + 0.01 + leaderBob, 0.15,
            actorScale, pitch, yaw, roll, false,
        );
        const weaponKey = model.weaponId || model.weaponAsset || 'bushaoxin';
        const firing = playing && model.muzzles.length > 0;
        const recoilZ = firing ? 0.09 : 0;
        const wpFx = model.weaponFx;
        const wpFxU = wpFx ? Math.max(0, Math.min(1, 1 - wpFx.timer / Math.max(1e-4, wpFx.maxTimer))) : 1;
        const wpFxPop = wpFx ? Math.sin(Math.min(1, wpFxU / 0.42) * Math.PI) * 0.72 : 0;
        const wpFxSpin = wpFx ? (1 - Math.pow(1 - wpFxU, 2.2)) * 360 : 0;
        const wpScale = (0.56 + model.weaponTier * 0.06) * actorScale * (1 + wpFxPop);
        const wpOffsetX = playing || model.phase === 'lost' ? -0.48 : -0.52;
        const wpOffsetZ = playing ? 0.34 - recoilZ : 0.04;
        const wpYaw = (playing || model.phase === 'lost' ? yaw - 90 : yaw - 32) + wpFxSpin;
        const wpPitch = playing || model.phase === 'lost' ? 0 : 8;
        const wpRoll = playing ? (firing ? -9 : -2) : -10;
        if (wpFx) {
            const wCol = wpFx.color || '#ffe566';
            const fade = Math.max(0, 1 - wpFxU);
            this.glowBatch?.pushUpright(sqX + wpOffsetX, ROAD_TOP_Y + 0.55 + leaderBob, wpOffsetZ, 1.65, 1.65, wCol, fade * 0.85);
            this.glowBatch?.pushUpright(sqX, 1.9, 0.20, 2.4 * (0.5 + fade * 0.5), 4.6, wCol, fade * 0.65);
        }
        this.placeVoxelMesh(
            'player-weapon', this.weaponVoxelMesh(weaponKey),
            sqX + wpOffsetX, ROAD_TOP_Y + 0.34 + leaderBob + wpFxPop * 0.35, wpOffsetZ,
            wpScale, wpScale, wpScale,
            wpPitch, wpYaw, wpRoll,
            '#ffffff', firing || Boolean(wpFx),
        );

        const followers = playing || model.phase === 'intro'
            ? Math.min(SQUAD_OFFSETS.length, Math.max(0, model.unitCount - 1))
            : 0;
        const fScale = 0.48 * actorScale;
        for (let i = 0; i < followers; i++) {
            const spot = SQUAD_OFFSETS[i];
            const fx = sqX + spot[0];
            const fz = 0.15 + spot[1];
            const phase = model.clock * 10.5 + (i + 1) * 0.85;
            const fBob = playing ? Math.abs(Math.sin(phase)) * 0.05 : 0;
            const fRoll = playing ? Math.cos(phase) * 3 : 0;
            this.pushShadow(fx, ROAD_TOP_Y + 0.006, fz, 0.54, 0.28);
            this.placeHeroActor(
                `squad-${i}`, heroKey, frames,
                fx, ROAD_TOP_Y + 0.01 + fBob, fz,
                fScale, pitch * 0.8, yaw, fRoll, true,
            );
        }
    }

    private gateMeshes(kind: VoxelGateKind): { arch: Mesh; glow: Mesh; fxColor: string } {
        if (kind === 'add') return { arch: this.voxelMeshes.gateAdd!, glow: this.voxelMeshes.gateGlowAdd!, fxColor: '#3cf0ae' };
        if (kind === 'sub') return { arch: this.voxelMeshes.gateSub!, glow: this.voxelMeshes.gateGlowSub!, fxColor: '#ff6d47' };
        if (kind === 'mul') return { arch: this.voxelMeshes.gateMul!, glow: this.voxelMeshes.gateGlowMul!, fxColor: '#45b8ff' };
        return { arch: this.voxelMeshes.gateDiv!, glow: this.voxelMeshes.gateGlowDiv!, fxColor: '#c96eff' };
    }

    private placeGateFx(
        slotId: string,
        kind: VoxelGateKind,
        x: number,
        z: number,
        clock: number,
        dim: boolean,
        flash: boolean,
        approaching: boolean,
    ) {
        const { arch, glow, fxColor } = this.gateMeshes(kind);
        const tint = flash ? '#fff6bd' : dim ? '#5a6b7a' : '#ffffff';

        this.placeVoxelMesh(slotId, arch, x, ROAD_TOP_Y + 0.01, z, 1, 1, 1, 0, 0, 0, tint, flash);
        this.pushShadow(x + 0.84, ROAD_TOP_Y + 0.006, z, 0.54, 0.30);
        this.pushShadow(x - 0.84, ROAD_TOP_Y + 0.006, z, 0.54, 0.30);

        if (dim) return;

        const pulse = 0.5 + 0.5 * Math.sin(clock * (approaching ? 9.5 : 4.2) + x);
        const glowIntensity = flash ? 3.2 : approaching ? 1.55 + pulse * 0.65 : 1.05 + pulse * 0.45;
        this.placeAdditiveMesh(
            `${slotId}-glow`, glow,
            x, ROAD_TOP_Y + 0.01, z,
            1, 1, 1, 0, 0, 0,
            flash ? '#fff8cc' : '#ffffff', glowIntensity,
        );

        const curtainIntensity = flash ? 2.6 : approaching ? 1.35 + pulse * 0.5 : 0.72 + pulse * 0.25;
        const curtainW = flash ? 1.56 : 1.36;
        const curtainH = flash ? 1.28 : 1.12;
        const curtainKey = flash ? 'gate-curtain-flash' : `gate-curtain-${kind}-${approaching ? 'near' : 'far'}`;
        this.placeScrollingAddQuad(
            `${slotId}-curtain`, curtainKey, clock,
            x, ROAD_TOP_Y + curtainH * 0.5 + 0.02, z,
            curtainW, curtainH, this.pixelTexs.gateCurtain!,
            flash ? '#fff6bd' : fxColor, 1, 1.4, 0, -clock * 1.45,
            curtainIntensity,
        );

        const padIntensity = approaching ? 1.5 + pulse * 0.55 : 0.58 + pulse * 0.18;
        const padW = approaching ? 2.0 : 1.65;
        const padH = approaching ? 0.82 : 0.58;
        this.placeStaticAddQuad(
            `${slotId}-pad`, x, ROAD_TOP_Y + 0.012, z,
            padW, padH, this.pixelTexs.lampGlow!,
            fxColor, padIntensity, -90, 180, 0,
        );
    }

    private placeCrateFx(
        slotId: string,
        tier: 0 | 1 | 2,
        x: number,
        y: number,
        z: number,
        scale: number,
        yaw: number,
        clock: number,
        hpRatio: number,
        flash: boolean,
    ) {
        const crateMesh = tier === 0
            ? this.voxelMeshes.crate0!
            : tier === 1 ? this.voxelMeshes.crate1! : this.voxelMeshes.crate2!;
        const glowMesh = tier === 0
            ? this.voxelMeshes.crateGlow0!
            : tier === 1 ? this.voxelMeshes.crateGlow1! : this.voxelMeshes.crateGlow2!;
        const weaponColor = WEAPONS[tier]?.color ?? '#7fd0ff';

        this.placeVoxelMesh(slotId, crateMesh, x, y, z, scale, scale, scale, 0, yaw, 0, '#ffffff', flash);

        const lowHp = hpRatio < 0.35;
        const pulseSpeed = lowHp ? 13 : 4.2 + tier * 0.8;
        const pulse = 0.5 + 0.5 * Math.sin(clock * pulseSpeed + x);
        const glowScale = scale * (1 + (flash ? 0.05 : pulse * 0.02));
        const glowIntensity = flash ? 3.0 : (1.15 + tier * 0.28) + pulse * (lowHp ? 0.95 : 0.45);
        this.placeAdditiveMesh(
            `${slotId}-glow`, glowMesh,
            x, y, z,
            glowScale, glowScale, glowScale, 0, yaw, 0,
            '#ffffff', glowIntensity,
        );

        const beamH = (1.85 + tier * 0.38) * scale;
        const beamW = (1.12 + tier * 0.14) * scale;
        const beamIntensity = flash ? 2.4 : (0.62 + tier * 0.22) + pulse * 0.25;
        const beamY = y + beamH * 0.48;
        const beamOy = -clock * (1.4 + tier * 0.35);
        const beamBaseKey = flash ? `crate-beam-flash-${tier}` : `crate-beam-${tier}`;
        this.placeScrollingAddQuad(
            `${slotId}-beam-a`, `${beamBaseKey}-a`, clock,
            x, beamY, z,
            beamW, beamH, this.pixelTexs.energyBeam!,
            flash ? '#ffffff' : weaponColor, 1, 1.35, 0, beamOy,
            beamIntensity, 0, 45, 0,
        );
        this.placeScrollingAddQuad(
            `${slotId}-beam-b`, `${beamBaseKey}-b`, clock,
            x, beamY, z,
            beamW, beamH, this.pixelTexs.energyBeam!,
            flash ? '#ffffff' : weaponColor, 1, 1.35, 0, beamOy - 0.35,
            beamIntensity, 0, 135, 0,
        );

        const auraScale = (1.65 + tier * 0.22) * scale * (0.94 + pulse * 0.1);
        this.placeStaticAddQuad(
            `${slotId}-aura`, x, ROAD_TOP_Y + 0.012, z,
            auraScale, auraScale * 0.62, this.pixelTexs.lampGlow!,
            weaponColor, flash ? 2.0 : 0.82 + tier * 0.18 + pulse * 0.28, -90, 180, 0,
        );
    }

    private syncGates(model: ZombieGateModel) {
        let gateSlot = 0;
        for (let i = 0; i < model.gates.length; i++) {
            const gate = model.gates[i];
            const z = (gate.row - model.playerY) * ROW_Z;
            if (z < -1.2 || z > 42) continue;
            const slotId = `gate-slot-${gateSlot++}`;
            const flash = gate.resolveFlash > 0 || (gate.hitFlash ?? 0) > 0;
            const dim = gate.resolved && !flash;
            const x = laneX(gate.lane);
            const approaching = !gate.resolved && gate.row - model.playerY < 6 && gate.row >= model.playerY - 0.15 && gate.lane === model.playerCol;

            this.placeGateFx(slotId, gate.kind, x, z, model.clock, dim, flash, approaching);
            this.placeLabel(slotId, gate.label, x, 1.41, z);
            if (!gate.resolved && (gate.charge ?? 0) > 0 && (gate.chargeStep ?? 0) > 0) {
                const ratio = Math.min(1, (gate.charge ?? 0) / (gate.chargeStep ?? 1));
                this.pushHpBar(x, ROAD_TOP_Y + 1.98, z, 1.05, ratio, '#ffe566');
            }
        }
    }

    private syncCrates(model: ZombieGateModel) {
        let crateSlot = 0;
        for (let i = 0; i < model.weaponCrates.length; i++) {
            const crate = model.weaponCrates[i];
            const z = (crate.y - model.playerY) * ROW_Z;
            if (z < -1.2 || z > 42) continue;
            const slotId = `crate-slot-${crateSlot++}`;
            const tier = Math.max(0, Math.min(2, crate.tier)) as 0 | 1 | 2;
            const weapon = WEAPONS[crate.tier] ?? WEAPONS[1];
            const x = laneX(crate.lane);
            const flash = crate.hitFlash > 0;
            const scale = flash ? 1.08 : 1.0;
            const bob = Math.sin(model.clock * 3.2 + crate.id) * 0.04;
            const yaw = Math.sin(model.clock * 1.8 + crate.id) * 14;
            const hpRatio = crate.hp / Math.max(1, crate.maxHp);

            this.pushShadow(x, ROAD_TOP_Y + 0.006, z, 1.25, 0.72);
            this.placeCrateFx(
                slotId, tier,
                x, ROAD_TOP_Y + 0.06 + bob, z,
                scale, yaw, model.clock, hpRatio, flash,
            );
            this.pushHpBar(x, ROAD_TOP_Y + 1.56 + bob, z, 1.15, hpRatio, weapon.color);
        }
    }

    private syncEnemies(model: ZombieGateModel) {
        const squirrelMesh = this.squirrelVoxelMesh();
        const glowTex = this.pixelTexs.lampGlow!;
        let enemySlot = 0;
        let auraSlot = 0;
        let dashSlot = 0;

        for (let i = 0; i < model.enemies.length; i++) {
            const enemy = model.enemies[i];
            if (enemy.state === 'dead') continue;
            const z = (enemy.y + (enemy.bobY ?? 0) - model.playerY) * ROW_Z;
            if (z < -1.5 || z > 43) continue;
            const def = resolveEnemyDef(enemy.kind);
            const baseScale = def.scale ?? 1.0;
            const baseSize = 1.22 * baseScale;
            const windupFlash = enemy.dashState === 'windup' && Math.sin(model.clock * 28) > 0;
            const flash = enemy.hitFlash > 0 || windupFlash;
            const hitT = enemy.hitFlash > 0 ? Math.min(1, enemy.hitFlash / 0.12) : 0;
            const sx = baseScale * (1 + hitT * 0.16);
            const sy = baseScale * (1 - hitT * 0.12);
            const sz = baseScale * (1 + hitT * 0.08);
            const x = laneX(enemy.displayLane) + (enemy.ox + (enemy.bobX ?? 0)) * 0.55;
            const hopLift = Math.max(0, enemy.bobY ?? 0) * 0.9;
            const y = ROAD_TOP_Y + 0.01 + hopLift;
            const hitZ = z + hitT * 0.18;
            const shScale = Math.max(0.65, 1 - hopLift * 1.4);
            const yaw = Math.sin(model.clock * 3.2 + enemy.id) * 6;
            const pitch = enemy.dashState === 'dashing'
                ? 18
                : enemy.state === 'chase' ? 6 + Math.sin(model.clock * 14 + enemy.id) * 4 : 0;
            const roll = (enemy.bobX ?? 0) * 40;

            if (enemy.kind === 'elite' || enemy.kind === 'guardian') {
                const pulse = 1 + Math.sin(model.clock * 6) * 0.1;
                const auraColor = enemy.kind === 'guardian' ? '#ff4d6d' : '#ffd65a';
                this.placeStaticAddQuad(
                    `elite-aura-slot-${auraSlot++}`, x, ROAD_TOP_Y + 0.016, z,
                    2.6 * pulse, 1.5 * pulse, glowTex, auraColor, enemy.kind === 'guardian' ? 1.45 : 1.2, -90, 180, 0,
                );
            }
            if (enemy.dashState === 'windup' || enemy.dashState === 'dashing') {
                const laneWorldX = laneX(enemy.lane);
                const stripLen = Math.max(2.5, Math.min(10, z));
                this.placeStaticAddQuad(
                    `dash-lane-slot-${dashSlot++}`, laneWorldX, ROAD_TOP_Y + 0.014, z * 0.5,
                    1.55, stripLen, glowTex, '#ff4848',
                    enemy.dashState === 'windup' ? 1.5 : 0.9, -90, 180, 0,
                );
            }

            this.pushShadow(x, ROAD_TOP_Y + 0.006, hitZ, baseSize * 0.78 * shScale, baseSize * 0.38 * shScale);
            this.placeVoxelMesh(
                `enemy-slot-${enemySlot++}`, squirrelMesh,
                x, y, hitZ,
                sx, sy, sz, pitch, yaw, roll,
                def.tint, flash,
            );

            if (enemy.state === 'chase') {
                this.aggroBatch?.pushUpright(x, y + baseSize * 1.14, z, 0.34, 0.44, def.tint);
            }
            if (enemy.kind === 'tank' || enemy.kind === 'elite' || enemy.kind === 'guardian' || enemy.hp < enemy.maxHp) {
                const ratio = Math.max(0, enemy.hp / enemy.maxHp);
                const barY = y + baseSize * 1.04 + (enemy.state === 'chase' ? 0.34 : 0.06);
                const barFill = enemy.kind === 'guardian'
                    ? '#ff4d6d'
                    : enemy.kind === 'elite' ? '#ffd65a' : ratio < 0.35 ? '#ff5050' : '#ff9a4d';
                this.pushHpBar(x, barY, z, baseSize * 0.85, ratio, barFill);
            }
        }
    }

    private syncDeadEnemies(model: ZombieGateModel) {
        if (model.deadEnemies.length === 0) return;
        const squirrelMesh = this.squirrelVoxelMesh();
        let deadSlot = 0;

        for (let i = 0; i < model.deadEnemies.length; i++) {
            const d = model.deadEnemies[i];
            const z = (d.y - model.playerY) * ROW_Z;
            if (z < -1.5 || z > 36) continue;
            const def = resolveEnemyDef(d.kind);
            const baseScale = def.scale ?? 1.0;
            const p = Math.max(0, Math.min(1, 1 - d.life / Math.max(1e-4, d.maxLife)));

            // Stage 1 (0..0.48): tip backward (+Z) with acceleration & slight bounce on ground slam
            let pitchDeg: number;
            if (p < 0.48) {
                const u = p / 0.48;
                pitchDeg = u * u * 90;
            } else if (p < 0.68) {
                const b = (p - 0.48) / 0.20;
                pitchDeg = 90 - Math.sin(b * Math.PI) * 9;
            } else {
                pitchDeg = 89;
            }
            const dirT = Math.min(1, p / 0.46);
            const yawDeg = d.fallAngleDeg * dirT;
            const rollDeg = d.fallRollDeg * dirT;

            // Slight upward tip-off hop during fall, then sink/flatten as voxel debris collapses out
            const lift = p < 0.48 ? Math.sin((p / 0.48) * Math.PI) * 0.14 : 0;
            const collapseT = p > 0.48 ? Math.min(1, (p - 0.48) / 0.42) : 0;
            const x = laneX(d.lane) + d.ox * 0.55;
            const y = ROAD_TOP_Y + 0.01 + lift + (p >= 0.48 ? 0.08 * (1 - collapseT) : 0);

            // Ground shadow shifts backward along the random fall direction and shrinks as corpse collapses
            const fallRad = yawDeg * DEG2RAD;
            const backShift = Math.sin(pitchDeg * DEG2RAD) * 0.52 * baseScale;
            const shFade = 1 - collapseT * 0.85;
            if (shFade > 0.08) {
                this.pushShadow(
                    x + Math.sin(fallRad) * backShift,
                    ROAD_TOP_Y + 0.006,
                    z + Math.cos(fallRad) * backShift,
                    1.05 * baseScale * shFade,
                    (0.45 + Math.sin(pitchDeg * DEG2RAD) * 0.48) * baseScale * shFade,
                );
            }

            if (collapseT >= 0.92) continue;

            // Compose exact world-space backward fall: qYaw * qPitch(+X => backward +Z) * qRoll
            Quat.fromAxisAngle(this.tmpQuatPitch, Vec3.UNIT_X, pitchDeg * DEG2RAD);
            Quat.fromAxisAngle(this.tmpQuatRoll, Vec3.UNIT_Z, rollDeg * DEG2RAD);
            Quat.fromAxisAngle(this.tmpQuatYaw, Vec3.UNIT_Y, yawDeg * DEG2RAD);
            Quat.multiply(this.tmpQuatOut, this.tmpQuatPitch, this.tmpQuatRoll);
            Quat.multiply(this.tmpQuatOut, this.tmpQuatYaw, this.tmpQuatOut);

            const bodyScale = baseScale * (1 - collapseT * 0.72);
            const thicknessScale = bodyScale * (1 - collapseT * 0.55);
            const flash = p < 0.14;
            this.placeVoxelMeshQuat(
                `dead-enemy-slot-${deadSlot++}`,
                squirrelMesh,
                x, y, z,
                bodyScale, bodyScale, thicknessScale,
                this.tmpQuatOut,
                def.tint,
                flash,
            );
        }
    }

    private syncEnemyProjectiles(model: ZombieGateModel) {
        const shotMesh = this.voxelMeshes.shot!;
        let projSlot = 0;
        for (let i = 0; i < model.enemyProjectiles.length; i++) {
            const p = model.enemyProjectiles[i];
            const z = (p.y - model.playerY) * ROW_Z;
            if (z < -1 || z > 35) continue;
            const x = laneX(p.lane);
            this.placeVoxelMesh(
                `eproj-slot-${projSlot++}`, shotMesh,
                x, 0.72, z,
                1.35, 1.35, 1.35, 0, 180, 0,
                p.color, true,
            );
            this.glowBatch?.pushUpright(x, 0.72, z, 0.78, 0.78, p.color, 0.62);
        }
    }

    private syncSkillFx(model: ZombieGateModel, px: number) {
        const glowTex = this.pixelTexs.lampGlow!;
        const curtainTex = this.pixelTexs.gateCurtain!;
        if (model.shieldTimer > 0) {
            const pulse = 1 + Math.sin(model.clock * 10) * 0.06;
            const shCol = model.shieldColor || '#64f5ec';
            this.placeStaticAddQuad(
                'skill-shield-pad', px, ROAD_TOP_Y + 0.018, 0.15,
                2.8 * pulse, 2.0 * pulse, glowTex, shCol, 1.5, -90, 180, 0,
            );
            this.placeScrollingAddQuad(
                'skill-shield-wall', 'skill-shield-wall', model.clock,
                px, 0.92, 1.15,
                2.0, 1.1, curtainTex, shCol, 1, 1.2, 0, -model.clock * 2.2,
                1.3,
            );
        }
        if (model.focusTimer > 0 || model.feverActive) {
            const pulse = 1 + Math.sin(model.clock * 14) * 0.08;
            const tint = model.focusTimer > 0 ? (model.focusColor || '#ffe566') : '#ff9a4d';
            this.placeStaticAddQuad(
                'skill-power-aura', px, ROAD_TOP_Y + 0.015, 0.15,
                2.4 * pulse, 1.65 * pulse, glowTex, tint, 1.35, -90, 180, 0,
            );
        }
        if (model.slowFieldTimer > 0) {
            const pulse = 0.85 + Math.sin(model.clock * 5) * 0.15;
            this.placeStaticAddQuad(
                'skill-slow-floor', 0, ROAD_TOP_Y + 0.016, 12.0,
                7.6, 26.0, glowTex, model.slowFieldColor || '#7fd8ff', 0.55 * pulse, -90, 180, 0,
            );
        }
        if (model.breathTimer > 0) {
            const pulse = 1.0 + Math.sin(model.clock * 18) * 0.14;
            this.placeScrollingAddQuad(
                'skill-breath-main', 'skill-breath-main', model.clock,
                px, 0.85, 6.8,
                2.3 * pulse, 13.0, curtainTex, '#e38cff', 1.4, 2.4, 0, -model.clock * 4.2,
                1.6,
            );
            this.placeStaticAddQuad(
                'skill-breath-floor', 0, ROAD_TOP_Y + 0.022, 6.8,
                6.8, 13.5, glowTex, '#ff9a4d', 0.95, -90, 180, 0,
            );
        }
        if (model.cleaveFxTimer > 0) {
            const prog = Math.max(0, Math.min(1, 1 - model.cleaveFxTimer / 0.6));
            const cz = (1.2 + prog * 9.5) * ROW_Z;
            const cx = laneX(model.cleaveFxLane);
            this.placeStaticAddQuad(
                'skill-cleave-arc', cx, 0.88, cz,
                4.8, 1.35, glowTex, '#ffd966', 2.0 * (1 - prog * 0.6), -35, 180, 0,
            );
        }
        if (model.beamFxTimer > 0) {
            const t = Math.max(0, Math.min(1, model.beamFxTimer / 1.0));
            for (let lane = 0; lane < 3; lane++) {
                this.placeScrollingAddQuad(
                    `skill-beam-${lane}`, `skill-beam-${lane}`, model.clock,
                    laneX(lane), 1.45, 11.5,
                    1.35 * (0.65 + t * 0.5), 24.0, curtainTex, '#f5d882', 1, 2.2, 0, -model.clock * 4.5,
                    2.1 * t,
                );
            }
        }
        if (model.waveFxTimer > 0) {
            const maxDur = Math.max(0.1, model.waveFxMaxDuration || BATTLE_CONFIG.skills.wave.fxDuration);
            const range = model.waveFxRange || BATTLE_CONFIG.skills.wave.range;
            const col = model.waveFxColor || '#64f5ec';
            const prog = Math.max(0, Math.min(1, 1 - model.waveFxTimer / maxDur));
            const waveZ = (0.4 + prog * range) * ROW_Z;
            this.placeScrollingAddQuad(
                'skill-wave-wall', 'skill-wave-wall', model.clock,
                0, 1.15, waveZ,
                7.2, 2.4, curtainTex, col, 2, 1.4, 0, -model.clock * 3.5,
                2.2 * (1 - prog * 0.5),
            );
            this.placeStaticAddQuad(
                'skill-wave-floor', 0, ROAD_TOP_Y + 0.02, waveZ,
                7.2, 3.0, glowTex, col, 1.7 * (1 - prog * 0.5), -90, 180, 0,
            );
        }
    }

    private syncShockwaves(model: ZombieGateModel) {
        if (model.shockwaves.length === 0) return;
        for (let i = 0; i < model.shockwaves.length; i++) {
            const sw = model.shockwaves[i];
            const z = (sw.y - model.playerY) * ROW_Z;
            if (z < -2.5 || z > 36) continue;
            const t = Math.max(0, Math.min(1, sw.life / Math.max(1e-4, sw.maxLife)));
            const x = laneX(sw.col);
            if (sw.style === 'pillar') {
                const pw = Math.max(0.65, sw.radius * 1.15 * (0.45 + t * 0.65));
                const ph = 3.2 + (1 - t) * 2.4;
                this.glowBatch?.pushUpright(x, ROAD_TOP_Y + ph * 0.42, z, pw, ph, sw.color, t * 0.68);
                this.glowBatch?.pushUpright(x, ROAD_TOP_Y + ph * 0.42, z - 0.05, pw * 0.36, ph, '#ffffff', t * 0.82);
                continue;
            }
            const rw = sw.radius * 2.15;
            this.glowBatch?.pushGround(x, ROAD_TOP_Y + 0.022, z, rw, rw * 0.68, sw.color, t * 0.72);
            const sparkCount = 8;
            const rad = sw.radius * 0.85;
            const spSize = Math.max(0.14, 0.34 * t);
            for (let k = 0; k < sparkCount; k++) {
                const ang = (k / sparkCount) * Math.PI * 2 + model.clock * 3;
                this.sparkBatch?.pushUpright(
                    x + Math.cos(ang) * rad,
                    ROAD_TOP_Y + 0.25 + (1 - t) * 0.35,
                    z + Math.sin(ang) * rad * 0.68,
                    spSize,
                    spSize,
                    k % 2 === 0 ? '#ffffff' : sw.color,
                    t * 0.85,
                );
            }
        }
    }

    private syncCombatFx(model: ZombieGateModel) {
        const shotMesh = this.voxelMeshes.shot!;
        const muzzleTex = this.pixelTexs.muzzle!;
        const customColor = model.weaponColor || '';

        for (let i = 0; i < model.muzzles.length; i++) {
            const m = model.muzzles[i];
            const weapon = WEAPONS[m.tier] ?? WEAPONS[0];
            const shotColor = model.feverActive ? '#ffe566' : (customColor || weapon.color);
            const t = m.life / m.maxLife;
            const z = (m.y - model.playerY) * ROW_Z;
            const w = (0.78 + m.tier * 0.28) * (0.75 + t * 0.55) * (model.feverActive ? 1.25 : 1);
            this.placeQuad(`muzzle-slot-${i}`, laneX(m.col), 0.78, z, w, w * 0.68, muzzleTex, shotColor, false);
        }

        // Preserve multi-origin & fanned barrage while skipping exact overlapping duplicates.
        this.seenShotKeys.clear();
        let shotSlot = 0;
        for (let i = model.shots.length - 1; i >= 0; i--) {
            const shot = model.shots[i];
            const shotPhase = evalShotPhase(shot);
            const fOff = Math.round((shot.fromOffsetX ?? 0) * 6) + 8;
            const tOff = Math.round((shot.toOffsetX ?? 0) * 6) + 8;
            const phaseBit = shotPhase.phase === 'impact' ? 1 : 0;
            const phaseStep = Math.round(
                (shotPhase.phase === 'travel' ? shotPhase.travelProgress : shotPhase.sparkProgress) * 10,
            );
            const key = (Math.round(shot.fromCol * 4) + 16) * 8388608
                + (Math.round(shot.toCol * 4) + 16) * 262144
                + (Math.round((shot.toY - model.playerY) * 4) + 32) * 4096
                + fOff * 256
                + tOff * 16
                + phaseBit * 12
                + phaseStep;
            if (this.seenShotKeys.has(key)) continue;
            this.seenShotKeys.add(key);

            const fromX = laneX(shot.fromCol) + (shot.fromOffsetX ?? 0) * LANE_SPAN * 0.52;
            const toX = laneX(shot.toCol) + (shot.toOffsetX ?? 0) * LANE_SPAN * 0.42;
            const fromZ = (shot.fromY - model.playerY) * ROW_Z;
            const toZ = (shot.toY - model.playerY) * ROW_Z;
            const weapon = WEAPONS[shot.tier] ?? WEAPONS[0];
            const shotColor = shot.fever ? '#ffe566' : (customColor || weapon.color);

            if (shotPhase.phase === 'travel') {
                if (shotSlot < MAX_VISIBLE_SHOT_MESHES) {
                    const progress = shotPhase.travelProgress;
                    const x = fromX + (toX - fromX) * progress;
                    const z = fromZ + (toZ - fromZ) * progress;
                    const yaw = Math.atan2(toX - fromX, toZ - fromZ) * 180 / Math.PI;
                    const scale = (0.92 + shot.tier * 0.28) * (shot.fever ? 1.22 : 1);
                    this.placeVoxelMesh(
                        `shot-slot-${shotSlot++}`, shotMesh,
                        x, 0.82, z,
                        scale, scale, scale * 1.25, 0, yaw, 0,
                        shotColor, true,
                    );
                }
            } else {
                // Burst impact spark only AFTER the 3D bolt has arrived at target.
                const spT = shotPhase.sparkProgress;
                const popCurve = spT < 0.28
                    ? 0.55 + (spT / 0.28) * 0.65
                    : 1.20 * (1 - ((spT - 0.28) / 0.72) * 0.78);
                const spSize = (0.62 + shot.tier * 0.18 + (shot.fever ? 0.18 : 0)) * popCurve;
                const spAlpha = Math.max(0, Math.min(1, 1.1 - spT * 0.95));
                this.sparkBatch?.pushUpright(toX, 0.84, toZ - 0.12, spSize, spSize, shotColor, spAlpha);
                if (spT < 0.42) {
                    const coreSize = spSize * 0.58;
                    this.sparkBatch?.pushUpright(toX, 0.84, toZ - 0.15, coreSize, coreSize, '#ffffff', (1 - spT / 0.42) * 0.95);
                }
            }
        }
    }

    private syncParticles(model: ZombieGateModel) {
        if (!this.particleBatch || model.particles.length === 0) return;
        for (let i = 0; i < model.particles.length; i++) {
            const p = model.particles[i];
            const z = (p.y - model.playerY) * ROW_Z;
            if (z < -1 || z > 35) continue;
            const t = Math.max(0, Math.min(1, p.life / p.maxLife));
            const s = (0.14 + 0.08 * p.size) * (0.45 + t * 0.65);
            const x = laneX(p.col) + p.ox * LANE_SPAN;
            this.particleBatch.pushUpright(x, ROAD_TOP_Y + p.h, z, s, s, p.color, Math.min(1, t * 1.6));
        }
    }

    private syncVoxelDebris(model: ZombieGateModel) {
        if (!this.cubeBatch || model.voxelDebris.length === 0) return;
        for (let i = 0; i < model.voxelDebris.length; i++) {
            const v = model.voxelDebris[i];
            const z = (v.y - model.playerY) * ROW_Z;
            if (z < -1.5 || z > 36) continue;
            const t = Math.max(0, Math.min(1, v.life / Math.max(1e-4, v.maxLife)));
            const shrink = t < 0.35 ? t / 0.35 : 1;
            const drawSize = v.size * shrink;
            const x = laneX(v.col) + v.ox * LANE_SPAN;
            this.cubeBatch.pushCube(x, ROAD_TOP_Y + v.h, z, drawSize, v.rx, v.ry, v.rz, v.color);
        }
    }

    private syncAmbientMotesAt(clock: number) {
        const vis = TUNNEL_THEME_VISUALS[this.activeTheme];
        for (let i = 0; i < 18; i++) {
            const phase = (clock * (0.20 + (i % 4) * 0.06) * vis.moteSpeedMul + i * 0.31) % 1;
            const fade = Math.sin(phase * Math.PI);
            const x = Math.sin(i * 2.1 + clock * 0.45) * 3.8;
            const y = 0.55 + phase * 3.7;
            const z = 2.5 + ((i * 2.4 + (1 - phase) * 3.6) % 27);
            const s = (0.14 + (i % 3) * 0.05) * (0.75 + fade * 0.35);
            const hex = vis.moteHexes[i % 3];
            this.glowBatch?.pushUpright(x, y, z, s, s, hex, fade * 0.48);
        }
    }

    private syncFeedback(model: ZombieGateModel) {
        if (model.feedback.length === 0) {
            this.hideAllFeedbackSlots();
            return;
        }

        this.activeFbById.clear();
        this.seenDmgCells.clear();

        // Collect up to MAX_FEEDBACK_SLOTS visible items, deduplicating stacked same-cell damage numbers
        const selected: typeof model.feedback = [];
        for (let i = model.feedback.length - 1; i >= 0 && selected.length < MAX_FEEDBACK_SLOTS; i--) {
            const f = model.feedback[i];
            const z = (f.y - model.playerY) * ROW_Z;
            if (z < -0.5 || z > 32) continue;
            if (f.kind === 'damage') {
                const cellKey = Math.round(f.col * 4 + 8) * 1024 + Math.round((f.y - model.playerY) * 3 + 32) * 8 + Math.round((f.life / f.maxLife) * 4);
                if (this.seenDmgCells.has(cellKey)) continue;
                this.seenDmgCells.add(cellKey);
            }
            selected.push(f);
            this.activeFbById.set(f.id, -1);
        }

        // Release slots whose bound feedback expired or moved out of view
        for (let s = 0; s < this.feedbackSlots.length; s++) {
            const slot = this.feedbackSlots[s];
            if (slot.boundId !== 0 && this.activeFbById.has(slot.boundId)) {
                this.activeFbById.set(slot.boundId, s);
            } else {
                slot.boundId = 0;
                if (slot.label.node.active) slot.label.node.active = false;
            }
        }

        // Bind & update visible feedback items without reassigning strings on already-bound slots
        let freeCursor = 0;
        for (let i = 0; i < selected.length; i++) {
            const f = selected[i];
            let slotIdx = this.activeFbById.get(f.id) ?? -1;
            if (slotIdx < 0) {
                while (freeCursor < MAX_FEEDBACK_SLOTS) {
                    const candidate = this.ensureFeedbackSlot(freeCursor);
                    if (candidate.boundId === 0) {
                        slotIdx = freeCursor++;
                        break;
                    }
                    freeCursor++;
                }
                if (slotIdx < 0) continue;
            }

            const slot = this.ensureFeedbackSlot(slotIdx);
            slot.boundId = f.id;
            const label = slot.label;
            if (!label.node.active) label.node.active = true;

            const t = Math.max(0, Math.min(1, f.life / f.maxLife));
            const rise = (1 - t) * (f.kind === 'damage' ? 0.65 : 0.85);
            const z = (f.y - model.playerY) * ROW_Z;
            this.tmpWorld.set(laneX(f.col), 1.48 + rise, z);
            this.camera.convertToUINode(this.tmpWorld, this.uiRoot, this.tmpUi);
            label.node.setPosition(this.tmpUi);

            const age = f.maxLife - f.life;
            const popBoost = age < 0.12 ? 1 + (1 - age / 0.12) * 0.35 : 1;
            const baseFontSize = f.kind === 'damage'
                ? (model.feverActive ? 27 : 24)
                : f.kind === 'gate' ? 31 : 26;
            const fontSize = Math.round(baseFontSize * (f.kind === 'gate' ? popBoost : 1));
            if (slot.lastFontSize !== fontSize) {
                slot.lastFontSize = fontSize;
                label.fontSize = fontSize;
                label.lineHeight = Math.round(fontSize * 1.2);
            }
            if (slot.lastText !== f.text) {
                slot.lastText = f.text;
                label.string = f.text;
            }
            const fill = f.kind === 'damage' ? '#ffe566' : f.good ? '#9dffb0' : '#ff8f8f';
            const alpha = Math.round(Math.min(1, t * 1.5) * 255);
            if (slot.lastHex !== fill || slot.lastAlpha !== alpha) {
                if (slot.lastHex !== fill) {
                    slot.lastHex = fill;
                    slot.color.fromHEX(fill);
                }
                slot.lastAlpha = alpha;
                slot.color.a = alpha;
                label.color = slot.color;
            }
        }
    }

    private ensureFeedbackSlot(index: number): FeedbackSlot {
        const existing = this.feedbackSlots[index];
        if (existing) return existing;
        const node = new Node(`track-fb-${index}`);
        node.layer = Layers.Enum.UI_2D;
        node.addComponent(UITransform).setContentSize(220, 48);
        this.uiRoot.addChild(node);
        const label = node.addComponent(Label);
        label.cacheMode = Label.CacheMode.CHAR;
        label.isBold = true;
        label.horizontalAlign = HorizontalTextAlignment.CENTER;
        label.verticalAlign = VerticalTextAlignment.CENTER;
        label.overflow = Label.Overflow.NONE;
        label.enableWrapText = false;
        label.fontFamily = 'Arial Black, Impact, Microsoft YaHei, sans-serif';
        const slot: FeedbackSlot = {
            label,
            boundId: 0,
            lastText: '',
            lastFontSize: 0,
            lastHex: '',
            lastAlpha: -1,
            color: new Color(255, 255, 255, 255),
        };
        this.feedbackSlots[index] = slot;
        return slot;
    }

    private hideAllFeedbackSlots() {
        for (let i = 0; i < this.feedbackSlots.length; i++) {
            const slot = this.feedbackSlots[i];
            if (!slot) continue;
            slot.boundId = 0;
            if (slot.label.node.isValid && slot.label.node.active) {
                slot.label.node.active = false;
            }
        }
    }

    private pushShadow(x: number, y: number, z: number, w: number, h: number) {
        this.shadowBatch?.pushGround(x, y, z, w, h, '#ffffff');
    }

    private pushHpBar(x: number, y: number, z: number, width: number, ratio: number, fillHex: string) {
        const r = Math.max(0, Math.min(1, ratio));
        this.hpBarBatch?.pushUpright(x, y, z, width + 0.06, 0.12, '#141414');
        if (r > 0) {
            const fillW = width * r;
            this.hpBarBatch?.pushUpright(x + (width - fillW) * 0.5, y, z - 0.01, fillW, 0.07, fillHex);
        }
    }

    private placeVoxelMesh(
        id: string,
        mesh: Mesh,
        x: number,
        y: number,
        z: number,
        sx: number,
        sy: number,
        sz: number,
        rx: number,
        ry: number,
        rz: number,
        tint: string,
        bright: boolean,
    ) {
        this.markLive(id);
        const actor = this.ensureActor(id, mesh);
        if (!actor.node.active) actor.node.active = true;
        actor.node.setPosition(x, y, z);
        actor.node.setScale(sx, sy, sz);
        actor.node.setRotationFromEuler(rx, ry, rz);
        if (actor.renderer.mesh !== mesh) actor.renderer.mesh = mesh;
        const mat = this.vertexMat(tint, bright);
        if (actor.renderer.sharedMaterial !== mat) actor.renderer.material = mat;
    }

    private placeVoxelMeshQuat(
        id: string,
        mesh: Mesh,
        x: number,
        y: number,
        z: number,
        sx: number,
        sy: number,
        sz: number,
        rot: Quat,
        tint: string,
        bright: boolean,
    ) {
        this.markLive(id);
        const actor = this.ensureActor(id, mesh);
        if (!actor.node.active) actor.node.active = true;
        actor.node.setPosition(x, y, z);
        actor.node.setScale(sx, sy, sz);
        actor.node.setRotation(rot);
        if (actor.renderer.mesh !== mesh) actor.renderer.mesh = mesh;
        const mat = this.vertexMat(tint, bright);
        if (actor.renderer.sharedMaterial !== mat) actor.renderer.material = mat;
    }

    private placeAdditiveMesh(
        id: string,
        mesh: Mesh,
        x: number,
        y: number,
        z: number,
        sx: number,
        sy: number,
        sz: number,
        rx: number,
        ry: number,
        rz: number,
        tint: string,
        intensity: number,
    ) {
        this.markLive(id);
        const actor = this.ensureActor(id, mesh);
        if (!actor.node.active) actor.node.active = true;
        actor.node.setPosition(x, y, z);
        actor.node.setScale(sx, sy, sz);
        actor.node.setRotationFromEuler(rx, ry, rz);
        if (actor.renderer.mesh !== mesh) actor.renderer.mesh = mesh;
        const mat = this.additiveVertexMat(tint, intensity);
        if (actor.renderer.sharedMaterial !== mat) actor.renderer.material = mat;
    }

    private placeStaticAddQuad(
        id: string,
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        tex: Texture2D,
        tint: string,
        intensity: number,
        rotX = 0,
        rotY = 180,
        rotZ = 0,
    ) {
        this.markLive(id);
        const actor = this.ensureActor(id, this.quadMesh);
        if (!actor.node.active) actor.node.active = true;
        actor.node.setPosition(x, y, z);
        actor.node.setScale(-w, -h, 1);
        actor.node.setRotationFromEuler(rotX, rotY, rotZ);
        if (actor.renderer.mesh !== this.quadMesh) actor.renderer.mesh = this.quadMesh;
        const mat = this.staticAdditiveQuadMat(tex, tint, intensity);
        if (actor.renderer.sharedMaterial !== mat) actor.renderer.material = mat;
    }

    private placeScrollingAddQuad(
        id: string,
        sharedFxKey: string,
        clock: number,
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        tex: Texture2D,
        tint: string,
        tx: number,
        ty: number,
        ox: number,
        oy: number,
        intensity: number,
        rotX = 0,
        rotY = 180,
        rotZ = 0,
    ) {
        this.markLive(id);
        const actor = this.ensureActor(id, this.quadMesh);
        if (!actor.node.active) actor.node.active = true;
        actor.node.setPosition(x, y, z);
        actor.node.setScale(-w, -h, 1);
        actor.node.setRotationFromEuler(rotX, rotY, rotZ);
        if (actor.renderer.mesh !== this.quadMesh) actor.renderer.mesh = this.quadMesh;
        const mat = this.scrollingAdditiveMat(sharedFxKey, clock, tex, tint, tx, ty, ox, oy, intensity);
        if (actor.renderer.sharedMaterial !== mat) actor.renderer.material = mat;
    }

    private placeQuad(
        id: string,
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        tex: Texture2D | null,
        tint: string,
        depthWrite: boolean,
        fallbackHex = '#4aa3ff',
        rotX = 0,
        rotZ = 0,
        bright = false,
    ) {
        this.markLive(id);
        const actor = this.ensureActor(id, this.quadMesh);
        if (!actor.node.active) actor.node.active = true;
        actor.node.setPosition(x, y, z);
        actor.node.setScale(-w, -h, 1);
        actor.node.setRotationFromEuler(rotX, 180, rotZ);
        if (actor.renderer.mesh !== this.quadMesh) actor.renderer.mesh = this.quadMesh;
        const mat = tex
            ? this.spriteMat(`${tex.name || tex.uuid || 'tex'}|${tint}|${depthWrite ? 1 : 0}|${bright ? 1 : 0}`, tex, tint, depthWrite, bright)
            : this.colorMat(fallbackHex);
        if (actor.renderer.sharedMaterial !== mat) actor.renderer.material = mat;
    }

    private ensureActor(id: string, mesh: Mesh | null): ActorEntry {
        let actor = this.actors.get(id);
        if (!actor) {
            const node = new Node(id);
            node.layer = Layers.Enum.DEFAULT;
            this.root.addChild(node);
            const renderer = node.addComponent(MeshRenderer);
            renderer.mesh = mesh;
            actor = { node, renderer };
            this.actors.set(id, actor);
        }
        return actor;
    }

    private placeLabel(id: string, text: string, x: number, y: number, z: number) {
        const actor = this.actors.get(id);
        if (!actor) return;
        if (!actor.label) {
            const node = new Node(`${id}-label`);
            node.layer = Layers.Enum.UI_2D;
            node.addComponent(UITransform).setContentSize(160, 48);
            this.uiRoot.addChild(node);
            const label = node.addComponent(Label);
            label.cacheMode = Label.CacheMode.CHAR;
            label.fontSize = 28;
            label.lineHeight = 32;
            label.isBold = true;
            label.color = new Color(255, 246, 232, 255);
            label.horizontalAlign = HorizontalTextAlignment.CENTER;
            label.verticalAlign = VerticalTextAlignment.CENTER;
            label.overflow = Label.Overflow.NONE;
            label.enableWrapText = false;
            label.fontFamily = 'Arial Black, Impact, Microsoft YaHei, sans-serif';
            actor.label = label;
        }
        const label = actor.label;
        if (!label.node.active) label.node.active = true;
        if (actor.lastLabelText !== text) {
            actor.lastLabelText = text;
            label.string = text;
        }
        this.tmpWorld.set(x, y, z);
        this.camera.convertToUINode(this.tmpWorld, this.uiRoot, this.tmpUi);
        label.node.setPosition(this.tmpUi);
        this.tmpWorld.set(x, y + 0.22, z);
        this.camera.convertToUINode(this.tmpWorld, this.uiRoot, this.tmpTop);
        const scale = Math.round(Math.min(1.6, Math.max(0.32, Math.abs(this.tmpTop.y - this.tmpUi.y) / 28)) * 50) / 50;
        if (actor.lastLabelScale !== scale) {
            actor.lastLabelScale = scale;
            label.node.setScale(scale, scale, 1);
        }
    }

    private colorMat(hex: string): Material {
        const cached = this.colorMats.get(hex);
        if (cached) return cached;
        const mat = new Material();
        mat.initialize({
            effectName: 'builtin-unlit',
            states: { rasterizerState: { cullMode: gfx.CullMode.NONE } },
        });
        mat.setProperty('mainColor', new Color().fromHEX(hex));
        this.colorMats.set(hex, mat);
        return mat;
    }

    private batchedFlatColorMat(): Material {
        const mat = new Material();
        mat.initialize({
            effectName: 'builtin-unlit',
            defines: { USE_VERTEX_COLOR: true },
            states: { rasterizerState: { cullMode: gfx.CullMode.NONE } },
        });
        mat.setProperty('mainColor', new Color(255, 255, 255, 255));
        return mat;
    }

    private batchedAdditiveSpriteMat(key: string, tex: Texture2D): Material {
        const cached = this.spriteMats.get(key);
        if (cached) return cached;
        const mat = new Material();
        mat.initialize({
            effectName: 'builtin-unlit',
            defines: { USE_TEXTURE: true, USE_VERTEX_COLOR: true },
            states: {
                rasterizerState: { cullMode: gfx.CullMode.NONE },
                blendState: {
                    targets: [{
                        blend: true,
                        blendSrc: gfx.BlendFactor.SRC_ALPHA,
                        blendDst: gfx.BlendFactor.ONE,
                        blendSrcAlpha: gfx.BlendFactor.ONE,
                        blendDstAlpha: gfx.BlendFactor.ONE_MINUS_SRC_ALPHA,
                    }],
                },
                depthStencilState: { depthTest: true, depthWrite: false },
            },
        });
        mat.setProperty('mainTexture', tex);
        mat.setProperty('mainColor', new Color(255, 255, 255, 255));
        this.spriteMats.set(key, mat);
        return mat;
    }

    private batchedSpriteMat(key: string, tex: Texture2D, depthWrite: boolean): Material {
        const cached = this.spriteMats.get(key);
        if (cached) return cached;
        const mat = new Material();
        mat.initialize({
            effectName: 'builtin-unlit',
            defines: { USE_TEXTURE: true, USE_VERTEX_COLOR: true },
            states: {
                rasterizerState: { cullMode: gfx.CullMode.NONE },
                blendState: {
                    targets: [{
                        blend: true,
                        blendSrc: gfx.BlendFactor.SRC_ALPHA,
                        blendDst: gfx.BlendFactor.ONE_MINUS_SRC_ALPHA,
                        blendSrcAlpha: gfx.BlendFactor.ONE,
                        blendDstAlpha: gfx.BlendFactor.ONE_MINUS_SRC_ALPHA,
                    }],
                },
                depthStencilState: { depthTest: true, depthWrite },
            },
        });
        mat.setProperty('mainTexture', tex);
        mat.setProperty('mainColor', new Color(255, 255, 255, 255));
        this.spriteMats.set(key, mat);
        return mat;
    }

    private texturedVertexMat(tag: string, tex: Texture2D, tintHex: string): Material {
        const key = `${tag}|${tintHex}`;
        const cached = this.texturedVertexMats.get(key);
        if (cached) return cached;
        const mat = new Material();
        mat.initialize({
            effectName: 'builtin-unlit',
            defines: { USE_TEXTURE: true, USE_VERTEX_COLOR: true },
            states: { rasterizerState: { cullMode: gfx.CullMode.BACK } },
        });
        mat.setProperty('mainTexture', tex);
        mat.setProperty('mainColor', new Color().fromHEX(tintHex));
        mat.setProperty('colorScale', new Vec3(1.08, 1.08, 1.08));
        this.texturedVertexMats.set(key, mat);
        return mat;
    }

    private vertexMat(tintHex: string, bright: boolean): Material {
        const key = `${tintHex}|${bright ? 1 : 0}`;
        const cached = this.vertexMats.get(key);
        if (cached) return cached;
        const mat = new Material();
        mat.initialize({
            effectName: 'builtin-unlit',
            defines: { USE_VERTEX_COLOR: true },
            states: { rasterizerState: { cullMode: gfx.CullMode.BACK } },
        });
        mat.setProperty('mainColor', new Color().fromHEX(tintHex));
        if (bright) mat.setProperty('colorScale', new Vec3(2.2, 2.2, 2.2));
        this.vertexMats.set(key, mat);
        return mat;
    }

    private tiledMat(key: string, tex: Texture2D, tx: number, ty: number, ox = 0, oy = 0): Material {
        const cached = this.texMats.get(key);
        if (cached) return cached;
        const mat = new Material();
        mat.initialize({
            effectName: 'builtin-unlit',
            defines: { USE_TEXTURE: true },
            states: { rasterizerState: { cullMode: gfx.CullMode.NONE } },
        });
        mat.setProperty('mainTexture', tex);
        mat.setProperty('tilingOffset', new Vec4(tx, ty, ox, oy));
        mat.setProperty('mainColor', new Color(255, 255, 255, 255));
        this.texMats.set(key, mat);
        return mat;
    }

    private spriteMat(key: string, tex: Texture2D, tint: string, depthWrite: boolean, bright: boolean): Material {
        const cached = this.spriteMats.get(key);
        if (cached) return cached;
        const mat = new Material();
        mat.initialize({
            effectName: 'builtin-unlit',
            defines: { USE_TEXTURE: true },
            states: {
                rasterizerState: { cullMode: gfx.CullMode.NONE },
                blendState: {
                    targets: [{
                        blend: true,
                        blendSrc: gfx.BlendFactor.SRC_ALPHA,
                        blendDst: gfx.BlendFactor.ONE_MINUS_SRC_ALPHA,
                        blendSrcAlpha: gfx.BlendFactor.ONE,
                        blendDstAlpha: gfx.BlendFactor.ONE_MINUS_SRC_ALPHA,
                    }],
                },
                depthStencilState: { depthTest: true, depthWrite },
            },
        });
        mat.setProperty('mainTexture', tex);
        mat.setProperty('mainColor', new Color().fromHEX(tint));
        if (bright) mat.setProperty('colorScale', new Vec3(2.4, 2.4, 2.4));
        this.spriteMats.set(key, mat);
        return mat;
    }

    private additiveVertexMat(tintHex: string, intensity: number): Material {
        const qInt = Math.round(intensity * 5) / 5;
        const key = `${tintHex}|${qInt}`;
        let mat = this.addVertexMats.get(key);
        if (!mat) {
            mat = new Material();
            mat.initialize({
                effectName: 'builtin-unlit',
                technique: 2,
                defines: { USE_VERTEX_COLOR: true },
                states: {
                    rasterizerState: { cullMode: gfx.CullMode.BACK },
                    depthStencilState: { depthTest: true, depthWrite: false },
                },
            });
            mat.setProperty('mainColor', new Color().fromHEX(tintHex));
            mat.setProperty('colorScale', new Vec3(qInt, qInt, qInt));
            this.addVertexMats.set(key, mat);
        }
        return mat;
    }

    private staticAdditiveQuadMat(tex: Texture2D, tintHex: string, intensity: number): Material {
        const qInt = Math.round(intensity * 5) / 5;
        const key = `${tex.name}|${tintHex}|${qInt}`;
        let mat = this.staticAddQuadMats.get(key);
        if (!mat) {
            mat = new Material();
            mat.initialize({
                effectName: 'builtin-unlit',
                technique: 2,
                defines: { USE_TEXTURE: true },
                states: {
                    rasterizerState: { cullMode: gfx.CullMode.NONE },
                    depthStencilState: { depthTest: true, depthWrite: false },
                },
            });
            mat.setProperty('mainTexture', tex);
            mat.setProperty('mainColor', new Color().fromHEX(tintHex));
            mat.setProperty('colorScale', new Vec3(qInt, qInt, qInt));
            this.staticAddQuadMats.set(key, mat);
        }
        return mat;
    }

    private scrollingAdditiveMat(
        sharedKey: string,
        clock: number,
        tex: Texture2D,
        tintHex: string,
        tx: number,
        ty: number,
        ox: number,
        oy: number,
        intensity: number,
    ): Material {
        const key = `${sharedKey}|${tintHex}`;
        let entry = this.scrollAddMats.get(key);
        if (!entry) {
            const mat = new Material();
            mat.initialize({
                effectName: 'builtin-unlit',
                technique: 2,
                defines: { USE_TEXTURE: true },
                states: {
                    rasterizerState: { cullMode: gfx.CullMode.NONE },
                    depthStencilState: { depthTest: true, depthWrite: false },
                },
            });
            mat.setProperty('mainTexture', tex);
            mat.setProperty('mainColor', new Color().fromHEX(tintHex));
            entry = { mat, updatedClock: Number.NaN };
            this.scrollAddMats.set(key, entry);
        }
        if (entry.updatedClock !== clock) {
            entry.updatedClock = clock;
            const qInt = Math.round(intensity * 10) / 10;
            this.tmpTiling.set(tx, ty, ox, oy % 1);
            this.tmpScale.set(qInt, qInt, qInt);
            entry.mat.setProperty('tilingOffset', this.tmpTiling);
            entry.mat.setProperty('colorScale', this.tmpScale);
        }
        return entry.mat;
    }
}
