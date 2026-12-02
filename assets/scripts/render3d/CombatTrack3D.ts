/**
 * Subway-style 3D voxel + pixel tunnel track. Rules stay in ZombieGateModel.
 * Architecture, characters, crates, corals, projectiles, and portals are sculpted from
 * fine-grained multi-voxel meshes with baked vertex AO; gates remain crisp pixel billboards.
 */
import {
    Camera, Color, FogInfo, gfx, HorizontalTextAlignment, Label, Layers, Material, Mesh,
    MeshRenderer, Node, primitives, Scene, SpriteFrame, Texture2D, UITransform, utils, Vec3,
    Vec4, VerticalTextAlignment,
} from 'cc';
import { BATTLE_CONFIG, resolveEnemyDef } from '../core/ZombieGateConfig';
import { ZombieGateModel, ZG_RULES, WEAPONS } from '../core/ZombieGateModel';
import { getCombatPixelBitmaps, type CombatPixelKey, type PixelBitmap } from './CombatPixelArt';
import {
    buildArchBayGeometry, buildCoralGeometry, buildCrateGeometry, buildCrateGlowGeometry,
    buildExitGateGeometry, buildFishGeometry, buildGateArchGeometry, buildGateGlowGeometry,
    buildGatePedestalGeometry, buildHeroVoxelGeometry, buildPlatformSegGeometry, buildRoadSegGeometry,
    buildShotGeometry, buildSquirrelGeometry, buildWallBayGeometry, buildWeaponVoxelGeometry,
    type VoxelGateKind, type VoxelGeometryData,
} from './voxel/index';
import { getArmoryDef } from '../meta/index';

/** Lane 0 is screen-left. This camera shows world +X on the left, so left lane uses +X. */
const LANE_X = [2.15, 0, -2.15];
const ROW_Z = 2.35;
const LANE_SPAN = 2.15;
const ROAD_ROWS = 18;
const TUNNEL_SEGS = 11;
const ARCH_EVERY = 2;
const BAY_LEN = ROW_Z * ARCH_EVERY;
const PLATFORM_TOP_Y = 0.60;
const ROAD_TOP_Y = 0.068;
const TUNNEL_CLEAR_COLOR = new Color(7, 20, 32, 255);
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
};

const STAGE_ATMOSPHERE_HEX: readonly string[] = [
    '#071420', // 珊瑚隧道
    '#061822', // 旧水站
    '#061c1d', // 酸液沟壑
    '#0a1424', // 沉船装甲库
    '#05111c', // 深海闸口
];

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
};

type TunnelBay = {
    node: Node;
};

type RoadSeg = {
    node: Node;
};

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
    private atmosphereStage = -1;
    private quadMesh: Mesh | null = null;
    private boxMesh: Mesh | null = null;
    private voxelMeshes: {
        roadSeg?: Mesh;
        platformSeg?: Mesh;
        wallBay?: Mesh;
        archBay?: Mesh;
        crate0?: Mesh;
        crate1?: Mesh;
        crate2?: Mesh;
        crateGlow0?: Mesh;
        crateGlow1?: Mesh;
        crateGlow2?: Mesh;
        coralRose?: Mesh;
        coralJade?: Mesh;
        shot?: Mesh;
        exitGate?: Mesh;
        gatePedestal?: Mesh;
        gateAdd?: Mesh;
        gateSub?: Mesh;
        gateMul?: Mesh;
        gateDiv?: Mesh;
        gateGlowAdd?: Mesh;
        gateGlowSub?: Mesh;
        gateGlowMul?: Mesh;
        gateGlowDiv?: Mesh;
        fish?: Mesh;
        dragon?: Mesh;
        book?: Mesh;
        cat?: Mesh;
        axe?: Mesh;
        weaponBushaoxin?: Mesh;
        weaponShaoxin?: Mesh;
        weaponHangbao?: Mesh;
        weaponHongwen?: Mesh;
        weaponDajieguo?: Mesh;
        squirrel?: Mesh;
    } = {};
    private bays: TunnelBay[] = [];
    private roadSegs: RoadSeg[] = [];
    private actors = new Map<string, ActorEntry>();
    private feedbackLabels: Label[] = [];
    private bed: Node | null = null;
    private colorMats = new Map<string, Material>();
    private spriteMats = new Map<string, Material>();
    private texMats = new Map<string, Material>();
    private vertexMats = new Map<string, Material>();
    private fxMats = new Map<string, Material>();
    private pixelTexs: Partial<Record<CombatPixelKey, Texture2D>> = {};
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
        this.camera.far = 90;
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
            this.quadMesh = utils.createMesh(primitives.quad());
            this.boxMesh = utils.createMesh(primitives.box({ width: 1, height: 1, length: 1 }));
            this.initPixelTextures();
            this.initVoxelMeshes();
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

    private applyAtmosphere(stage: number) {
        const themeIdx = Math.floor((Math.max(1, Math.floor(stage || 1)) - 1) / 5) % STAGE_ATMOSPHERE_HEX.length;
        if (themeIdx === this.atmosphereStage) return;
        this.atmosphereStage = themeIdx;
        const color = new Color().fromHEX(STAGE_ATMOSPHERE_HEX[themeIdx] ?? '#071420');
        this.camera.clearColor = color.clone();
        const fog = (this.sceneNode as unknown as Scene | null)?.globals?.fog;
        if (fog) fog.fogColor = color.clone();
    }

    sync(model: ZombieGateModel, frames: ArtFrames) {
        if (!this.ready) return;
        const show = model.phase === 'playing' || model.phase === 'intro'
            || model.phase === 'won' || model.phase === 'lost' || model.phase === 'ready';
        this.root.active = show;
        if (!show) {
            this.hideFeedbackLabels(0);
            return;
        }

        this.applyAtmosphere(model.stage || 1);
        const playing = model.phase === 'playing';
        const px = laneX(model.displayCol);
        const camX = px * 0.64;
        const speedBoost = Math.max(0, model.speedMultiplier - 1);
        const targetFov = 46 + Math.min(7, speedBoost * 6.5) + (model.shieldTimer > 0 ? 4 : 0);
        this.camera.fov = targetFov;
        const shakeAmp = Math.max(model.impact * 0.14, model.waveFxTimer > 0.35 ? 0.10 : 0);
        const shakeX = shakeAmp > 0 ? Math.sin(model.clock * 46) * shakeAmp : 0;
        const shakeY = shakeAmp > 0 ? Math.cos(model.clock * 54) * shakeAmp * 0.7 : 0;
        const camBob = playing ? Math.sin(model.clock * (10 + speedBoost * 4)) * 0.025 : 0;
        this.camNode.setPosition(camX + shakeX, 3.88 + camBob + shakeY, -7.35);
        this.camNode.lookAt(new Vec3(camX * 0.78, 0.75, 14.5));

        this.layoutRoad(model.playerY);
        this.layoutTunnel(model.playerY);

        const live = new Set<string>();
        this.syncTunnelPropsAt(model.clock, model.playerY, live);
        this.syncTrackMarkers(model, live);
        this.syncSquad(model, px, live, frames);
        this.syncGates(model, live);
        this.syncCrates(model, live);
        this.syncEnemies(model, live);
        this.syncEnemyProjectiles(model, live);
        this.syncSkillFx(model, px, live);
        this.syncCombatFx(model, live);
        this.syncAmbientMotesAt(model.clock, live);
        this.syncFeedback(model);

        for (const [id, actor] of this.actors) {
            if (live.has(id)) continue;
            actor.node.active = false;
            if (actor.label) actor.label.node.active = false;
        }
    }

    syncShowcase(clock: number, state: OutOfMatchShowcaseState, frames: ArtFrames) {
        if (!this.ready) return;
        this.root.active = true;
        this.hideFeedbackLabels(0);
        this.applyAtmosphere(state.stage || 1);

        const page = state.page;
        const isHeroTurntable = page === 'heroes' && (!state.heroTab || state.heroTab === 'roster');
        const isWeaponTurntable = page === 'weapons' || page === 'armory' || (page === 'heroes' && state.heroTab === 'armory');
        const isStaticVista = page === 'lobby' || isHeroTurntable || isWeaponTurntable || page === 'results';
        const virtualPlayerY = isStaticVista ? 0 : clock * 0.65;

        this.layoutRoad(virtualPlayerY);
        this.layoutTunnel(virtualPlayerY);

        if (page === 'lobby') {
            this.camNode.setPosition(Math.sin(clock * 0.65) * 0.28, 2.20 + Math.sin(clock * 1.3) * 0.03, -5.2);
            this.camNode.lookAt(new Vec3(0, 0.25, 4.0));
        } else if (isHeroTurntable || isWeaponTurntable) {
            // Unified centered upper 3D showcase stage for heroes and weapons
            this.camNode.setPosition(0, 2.02, -4.45);
            this.camNode.lookAt(new Vec3(0, 0.34, 4.0));
        } else if (page === 'results') {
            this.camNode.setPosition(Math.sin(clock * 0.8) * 0.30, 2.15, -5.2);
            this.camNode.lookAt(new Vec3(0, -0.95, 3.5));
        } else {
            this.camNode.setPosition(Math.sin(clock * 0.45) * 0.28, 3.4, -6.8);
            this.camNode.lookAt(new Vec3(0, 1.15, 13.0));
        }

        const live = new Set<string>();
        this.syncTunnelPropsAt(clock, virtualPlayerY, live);
        this.syncAmbientMotesAt(clock, live);

        const heroKey = state.heroId || state.heroAsset || 'fish';
        const equippedWDef = getArmoryDef(state.weaponId ?? state.equippedWeaponTier);
        const previewWDef = getArmoryDef(state.previewWeaponId ?? state.weaponId ?? state.equippedWeaponTier);
        const shadowTex = this.pixelTexs.shadow!;
        const glowTex = this.pixelTexs.lampGlow!;

        if (isHeroTurntable) {
            const previewKey = state.previewHeroId || heroKey;
            const yaw = state.previewYaw ?? (18 + Math.sin(clock * 0.9) * 16);
            const bob = Math.abs(Math.sin(clock * 2.2)) * 0.04;
            this.placeGroundShadow('player-sh', 0, ROAD_TOP_Y + 0.006, 4.0, 1.65, 0.80, shadowTex, live);
            this.placeQuad('show-hero-pad', 0, ROAD_TOP_Y + 0.012, 4.0, 2.45, 1.38, glowTex, '#64f5ec', live, false, undefined, -90);
            this.placeHeroActor(
                'player', previewKey, frames,
                0, ROAD_TOP_Y + 0.02 + bob, 4.0,
                1.42, 0, yaw, 0,
                live,
            );
        } else if (isWeaponTurntable) {
            const yaw = state.previewYaw ?? (18 + Math.sin(clock * 0.9) * 18);
            const bob = Math.sin(clock * 2.4) * 0.05;
            this.placeGroundShadow('wp-show-sh', 0, ROAD_TOP_Y + 0.006, 4.0, 1.95, 0.88, shadowTex, live);
            this.placeQuad('show-wp-pad', 0, ROAD_TOP_Y + 0.012, 4.0, 2.75, 1.48, glowTex, previewWDef.color, live, false, undefined, -90);
            this.placeVoxelMesh(
                'show-weapon-main', this.weaponVoxelMesh(previewWDef.id),
                0, ROAD_TOP_Y + 0.34 + bob, 4.0,
                1.62, 1.62, 1.62,
                8, yaw, -10,
                '#ffffff', false, live,
            );
        } else if (page === 'lobby') {
            for (let lane = 0; lane < 3; lane++) {
                this.placeQuad(
                    `start-mark-${lane}`, LANE_X[lane], ROAD_TOP_Y + 0.01, 5.8, 1.85, 0.34,
                    this.pixelTexs.startLine!, '#ffffff', live, false, '#e2b657', -90,
                );
            }
            const bob = Math.abs(Math.sin(clock * 2.4)) * 0.05;
            const heroYaw = Math.sin(clock * 1.5) * 14;
            this.placeGroundShadow('player-sh', 0, ROAD_TOP_Y + 0.006, 4.0, 1.4, 0.68, shadowTex, live);
            this.placeQuad('show-hero-pad', 0, ROAD_TOP_Y + 0.012, 4.0, 2.2, 1.25, glowTex, '#ffe566', live, false, undefined, -90);
            this.placeHeroActor(
                'player', heroKey, frames,
                0, ROAD_TOP_Y + 0.01 + bob, 4.0,
                1.22, 0, heroYaw, 0,
                live,
            );
            this.placeVoxelMesh(
                'player-weapon', this.weaponVoxelMesh(equippedWDef.id),
                -0.62, ROAD_TOP_Y + 0.38 + bob, 3.82,
                0.62, 0.62, 0.62,
                10, heroYaw - 32, -12,
                '#ffffff', false, live,
            );
            const followers = Math.min(4, Math.max(0, (state.initialUnits || 1) - 1));
            for (let i = 0; i < followers; i++) {
                const spot = SQUAD_OFFSETS[i];
                const fx = spot[0] * 1.1;
                const fz = 4.0 + spot[1] * 0.9;
                const fBob = Math.abs(Math.sin(clock * 2.4 + (i + 1) * 0.8)) * 0.04;
                this.placeGroundShadow(`squad-sh-${i}`, fx, ROAD_TOP_Y + 0.006, fz, 0.62, 0.32, shadowTex, live);
                this.placeHeroActor(
                    `squad-${i}`, heroKey, frames,
                    fx, ROAD_TOP_Y + 0.01 + fBob, fz,
                    0.60, 0, Math.sin(clock * 1.5 + i * 0.4) * 12, 0,
                    live,
                );
            }
            const wpBob = Math.sin(clock * 2.6) * 0.06;
            this.placeGroundShadow('show-crate-sh', 1.68, ROAD_TOP_Y + 0.006, 4.4, 1.32, 0.76, shadowTex, live);
            this.placeQuad('show-wp-aura', 1.68, ROAD_TOP_Y + 0.014, 4.4, 1.85, 1.05, glowTex, equippedWDef.color, live, false, undefined, -90);
            this.placeVoxelMesh(
                'show-crate-weapon', this.weaponVoxelMesh(equippedWDef.id),
                1.68, ROAD_TOP_Y + 0.32 + wpBob, 4.4,
                0.92, 0.92, 0.92,
                8, clock * 38, -12,
                '#ffffff', false, live,
            );

            const showGates: Array<{ id: string; lane: number; kind: VoxelGateKind }> = [
                { id: 'show-gate-l', lane: 0, kind: 'add' },
                { id: 'show-gate-r', lane: 2, kind: 'mul' },
            ];
            for (const g of showGates) {
                const gx = LANE_X[g.lane];
                const gz = 13.0;
                this.placeGateFx(g.id, g.kind, gx, gz, clock, false, false, false, live);
            }
            if (state.stage >= 5 && state.stage % 5 === 0) {
                const pulse = 1 + Math.sin(clock * 4) * 0.04;
                this.placeQuad('exit-glow', 0, 2.0, 26.35, 5.8 * pulse, 4.4 * pulse, glowTex, '#64f5ec', live, false);
                this.placeVoxelMesh('exit-portal', this.voxelMeshes.exitGate!, 0, ROAD_TOP_Y + 0.05, 26, 1, 1, 1, 0, 0, 0, '#ffffff', false, live);
            }
        } else if (page === 'results') {
            if (state.result === 'won') {
                const pulse = 1 + Math.sin(clock * 4) * 0.05;
                this.placeQuad('exit-glow', 0, 2.0, 9.85, 5.8 * pulse, 4.4 * pulse, glowTex, '#64f5ec', live, false);
                this.placeVoxelMesh('exit-portal', this.voxelMeshes.exitGate!, 0, ROAD_TOP_Y + 0.05, 9.5, 1, 1, 1, 0, 0, 0, '#ffffff', false, live);
                const joyBob = Math.abs(Math.sin(clock * 5.2)) * 0.16;
                this.placeGroundShadow('player-sh', 0, ROAD_TOP_Y + 0.006, 5.4, 1.32 - joyBob * 1.2, 0.62, shadowTex, live);
                this.placeHeroActor(
                    'player', heroKey, frames,
                    0, ROAD_TOP_Y + 0.01 + joyBob, 5.4,
                    1.15, 0, Math.sin(clock * 3.5) * 16, 0,
                    live,
                );
                this.placeVoxelMesh(
                    'player-weapon', this.weaponVoxelMesh(equippedWDef.id),
                    -0.56, ROAD_TOP_Y + 0.34 + joyBob, 5.24,
                    0.58, 0.58, 0.58,
                    8, Math.sin(clock * 3.5) * 16 - 32, -14,
                    '#ffffff', false, live,
                );
                for (let i = 0; i < 2; i++) {
                    const spot = SQUAD_OFFSETS[i];
                    const fx = spot[0] * 1.25;
                    const fz = 5.4 + spot[1] * 0.9;
                    const fBob = Math.abs(Math.sin(clock * 5.2 + (i + 1) * 0.7)) * 0.11;
                    this.placeGroundShadow(`squad-sh-${i}`, fx, ROAD_TOP_Y + 0.006, fz, 0.6, 0.3, shadowTex, live);
                    this.placeHeroActor(
                        `squad-${i}`, heroKey, frames,
                        fx, ROAD_TOP_Y + 0.01 + fBob, fz,
                        0.58, 0, Math.sin(clock * 3.5 + i) * 14, 0,
                        live,
                    );
                }
            } else {
                this.placeGroundShadow('player-sh', 0, ROAD_TOP_Y + 0.006, 5.2, 1.25, 0.58, shadowTex, live);
                this.placeHeroActor(
                    'player', heroKey, frames,
                    0, ROAD_TOP_Y + 0.01, 5.2,
                    1.12, -8, 180, 0,
                    live,
                );
            }
        }

        for (const [id, actor] of this.actors) {
            if (!live.has(id)) actor.node.active = false;
            if (actor.label) actor.label.node.active = false;
        }
    }

    private enableSceneFog(sceneNode: Node) {
        const fog = (sceneNode as unknown as Scene | null)?.globals?.fog;
        if (!fog) return;
        fog.enabled = true;
        fog.type = FogInfo.FogType.LINEAR;
        fog.fogColor = TUNNEL_CLEAR_COLOR.clone();
        fog.fogStart = 18;
        fog.fogEnd = 42;
    }

    private initPixelTextures() {
        const bitmaps = getCombatPixelBitmaps();
        for (const key of Object.keys(bitmaps) as CombatPixelKey[]) {
            this.pixelTexs[key] = this.bitmapToTexture(key, bitmaps[key]);
        }
    }

    private initVoxelMeshes() {
        this.voxelMeshes.roadSeg = this.toMesh(buildRoadSegGeometry());
        this.voxelMeshes.platformSeg = this.toMesh(buildPlatformSegGeometry());
        this.voxelMeshes.wallBay = this.toMesh(buildWallBayGeometry());
        this.voxelMeshes.archBay = this.toMesh(buildArchBayGeometry());
        this.voxelMeshes.crate0 = this.toMesh(buildCrateGeometry(0));
        this.voxelMeshes.crate1 = this.toMesh(buildCrateGeometry(1));
        this.voxelMeshes.crate2 = this.toMesh(buildCrateGeometry(2));
        this.voxelMeshes.crateGlow0 = this.toMesh(buildCrateGlowGeometry(0));
        this.voxelMeshes.crateGlow1 = this.toMesh(buildCrateGlowGeometry(1));
        this.voxelMeshes.crateGlow2 = this.toMesh(buildCrateGlowGeometry(2));
        this.voxelMeshes.coralRose = this.toMesh(buildCoralGeometry(true));
        this.voxelMeshes.coralJade = this.toMesh(buildCoralGeometry(false));
        this.voxelMeshes.shot = this.toMesh(buildShotGeometry());
        this.voxelMeshes.exitGate = this.toMesh(buildExitGateGeometry());
        this.voxelMeshes.gatePedestal = this.toMesh(buildGatePedestalGeometry());
        this.voxelMeshes.gateAdd = this.toMesh(buildGateArchGeometry('add'));
        this.voxelMeshes.gateSub = this.toMesh(buildGateArchGeometry('sub'));
        this.voxelMeshes.gateMul = this.toMesh(buildGateArchGeometry('mul'));
        this.voxelMeshes.gateDiv = this.toMesh(buildGateArchGeometry('div'));
        this.voxelMeshes.gateGlowAdd = this.toMesh(buildGateGlowGeometry('add'));
        this.voxelMeshes.gateGlowSub = this.toMesh(buildGateGlowGeometry('sub'));
        this.voxelMeshes.gateGlowMul = this.toMesh(buildGateGlowGeometry('mul'));
        this.voxelMeshes.gateGlowDiv = this.toMesh(buildGateGlowGeometry('div'));
        this.voxelMeshes.fish = this.toMesh(buildFishGeometry());
        this.voxelMeshes.dragon = this.toMesh(buildHeroVoxelGeometry('dragon'));
        this.voxelMeshes.book = this.toMesh(buildHeroVoxelGeometry('book'));
        this.voxelMeshes.cat = this.toMesh(buildHeroVoxelGeometry('cat'));
        this.voxelMeshes.axe = this.toMesh(buildHeroVoxelGeometry('axe'));
        this.voxelMeshes.weaponBushaoxin = this.toMesh(buildWeaponVoxelGeometry('bushaoxin'));
        this.voxelMeshes.weaponShaoxin = this.toMesh(buildWeaponVoxelGeometry('shaoxin'));
        this.voxelMeshes.weaponHangbao = this.toMesh(buildWeaponVoxelGeometry('hangbao'));
        this.voxelMeshes.weaponHongwen = this.toMesh(buildWeaponVoxelGeometry('hongwen'));
        this.voxelMeshes.weaponDajieguo = this.toMesh(buildWeaponVoxelGeometry('dajieguo'));
        this.voxelMeshes.squirrel = this.toMesh(buildSquirrelGeometry());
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

    private bitmapToTexture(name: string, bmp: PixelBitmap): Texture2D {
        const tex = new Texture2D(name);
        tex.reset({
            width: bmp.width,
            height: bmp.height,
            format: Texture2D.PixelFormat.RGBA8888,
        });
        tex.setFilters(Texture2D.Filter.NEAREST, Texture2D.Filter.NEAREST);
        tex.setWrapMode(Texture2D.WrapMode.REPEAT, Texture2D.WrapMode.REPEAT);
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
        bedRenderer.material = this.colorMat('#091520');
        this.bed = bed;

        const vMat = this.vertexMat('#ffffff', false);
        for (let i = 0; i < ROAD_ROWS; i++) {
            const seg = new Node(`road-seg-${i}`);
            seg.layer = Layers.Enum.DEFAULT;
            this.root.addChild(seg);

            this.addMeshChild(seg, 'track', this.voxelMeshes.roadSeg!, vMat, 0, 0, 0, 0);
            this.addMeshChild(seg, 'plat-l', this.voxelMeshes.platformSeg!, vMat, 3.28, 0.06, 0, 0);
            this.addMeshChild(seg, 'plat-r', this.voxelMeshes.platformSeg!, vMat, -3.28, 0.06, ROW_Z, 180);

            this.roadSegs.push({ node: seg });
        }
    }

    private layoutRoad(playerY: number) {
        const base = Math.floor(playerY);
        const zStart = (base - 2 - playerY) * ROW_Z;
        const span = ROW_Z * ROAD_ROWS;
        this.bed?.setPosition(0, -0.02, zStart + span * 0.5);
        for (let i = 0; i < ROAD_ROWS; i++) {
            const row = base - 2 + i;
            const z0 = (row - playerY) * ROW_Z;
            const seg = this.roadSegs[i];
            seg.node.active = true;
            seg.node.setPosition(0, 0, z0);
        }
    }

    private buildTunnel() {
        const vMat = this.vertexMat('#ffffff', false);
        const ceilMat = this.tiledMat('tunnel-ceil', this.pixelTexs.tunnelCeiling!, 4, 2);

        for (let i = 0; i < TUNNEL_SEGS; i++) {
            const bay = new Node(`bay-${i}`);
            bay.layer = Layers.Enum.DEFAULT;
            this.root.addChild(bay);

            // Sculpted relief side walls + curved haunches (+X and mirrored 180° for -X)
            this.addMeshChild(bay, 'wall-l', this.voxelMeshes.wallBay!, vMat, 4.95, 0, 0, 0);
            this.addMeshChild(bay, 'wall-r', this.voxelMeshes.wallBay!, vMat, -4.95, 0, BAY_LEN, 180);
            // Center ceiling crown above arch
            if (this.boxMesh) {
                const ceil = new Node('ceil-cap');
                ceil.layer = Layers.Enum.DEFAULT;
                bay.addChild(ceil);
                ceil.setPosition(0, 5.28, BAY_LEN * 0.5);
                ceil.setScale(5.9, 0.25, BAY_LEN);
                const cr = ceil.addComponent(MeshRenderer);
                cr.mesh = this.boxMesh;
                cr.material = ceilMat;
            }
            // Ornate voxel arch frame at bay entrance
            this.addMeshChild(bay, 'arch', this.voxelMeshes.archBay!, vMat, 0, 0, 0, 0);

            this.bays.push({ node: bay });
        }
    }

    private layoutTunnel(playerY: number) {
        const origin = Math.floor(playerY / ARCH_EVERY) * ARCH_EVERY - ARCH_EVERY;
        for (let i = 0; i < this.bays.length; i++) {
            const row = origin + i * ARCH_EVERY;
            const z = (row - playerY) * ROW_Z;
            const bay = this.bays[i];
            bay.node.setPosition(0, 0, z);
            bay.node.active = z > -8 && z < 44;
        }
    }

    private syncTunnelPropsAt(clock: number, playerY: number, live: Set<string>) {
        const origin = Math.floor(playerY / ARCH_EVERY) * ARCH_EVERY - ARCH_EVERY;
        const glowTex = this.pixelTexs.lampGlow!;
        const shadowTex = this.pixelTexs.shadow!;

        for (let i = 0; i < this.bays.length; i++) {
            const bay = this.bays[i];
            if (!bay.node.active) continue;
            const row = origin + i * ARCH_EVERY;
            const z = bay.node.position.z;
            if (z < -1.5 || z > 36) continue;

            // Warm pixel halo around the 3D voxel wall lanterns (x = ±4.20, y = 2.24)
            const pulse = 0.92 + Math.sin(clock * 2.8 + row * 0.7) * 0.08;
            for (const side of [-1, 1]) {
                const tag = side < 0 ? 'r' : 'l';
                this.placeQuad(`lamp-glow-${i}-${tag}`, side * 4.20, 2.24, z - 0.16, 1.3 * pulse, 1.3 * pulse, glowTex, '#ffffff', live, false);

                // 3D branching voxel coral clusters in stone planters on the raised platforms
                const coralZ = z + BAY_LEN * 0.48;
                if (coralZ > -1.2 && coralZ < 35) {
                    const rose = ((Math.abs(row) / ARCH_EVERY) % 2 === 0) === (side < 0);
                    const cx = side * 3.82;
                    const yaw = ((Math.abs(row) * 37 + (side > 0 ? 15 : 65)) % 90) - 45;
                    this.placeGroundShadow(`coral-sh-${i}-${tag}`, cx, PLATFORM_TOP_Y + 0.01, coralZ, 0.85, 0.48, shadowTex, live);
                    this.placeVoxelMesh(
                        `coral-${i}-${tag}`,
                        rose ? this.voxelMeshes.coralRose! : this.voxelMeshes.coralJade!,
                        cx, PLATFORM_TOP_Y + 0.03, coralZ,
                        1.08, 1.08, 1.08, 0, yaw, 0,
                        '#ffffff', false, live,
                    );
                }
            }
        }
    }

    private syncTrackMarkers(model: ZombieGateModel, live: Set<string>) {
        const startZ = (2.2 - model.playerY) * ROW_Z;
        if (startZ > -2 && startZ < 34) {
            for (let lane = 0; lane < 3; lane++) {
                this.placeQuad(
                    `start-mark-${lane}`, LANE_X[lane], ROAD_TOP_Y + 0.01, startZ, 1.85, 0.34,
                    this.pixelTexs.startLine!, '#ffffff', live, false, '#e2b657', -90,
                );
            }
        }

        const finishRow = model.finishRow;
        const finishZ = (finishRow - model.playerY) * ROW_Z;
        if (finishZ > -2 && finishZ < 40) {
            const pulse = 1 + Math.sin(model.clock * 4) * 0.04;
            this.placeQuad(
                'exit-glow', 0, 2.0, finishZ + 0.35, 5.8 * pulse, 4.4 * pulse,
                this.pixelTexs.lampGlow!, '#64f5ec', live, false,
            );
            this.placeVoxelMesh(
                'exit-portal', this.voxelMeshes.exitGate!,
                0, ROAD_TOP_Y + 0.05, finishZ,
                1, 1, 1, 0, 0, 0,
                '#ffffff', false, live,
            );
        }
    }

    private heroVoxelMesh(heroKey: string): Mesh {
        switch (heroKey) {
            case 'dragon':
            case 'chatgpt-dragon':
                return this.voxelMeshes.dragon ?? this.voxelMeshes.fish!;
            case 'book':
            case 'claude-book':
                return this.voxelMeshes.book ?? this.voxelMeshes.fish!;
            case 'cat':
            case 'gemini-cat':
                return this.voxelMeshes.cat ?? this.voxelMeshes.fish!;
            case 'axe':
            case 'grok-axe':
                return this.voxelMeshes.axe ?? this.voxelMeshes.fish!;
            default:
                return this.voxelMeshes.fish!;
        }
    }

    private weaponVoxelMesh(weaponKey: string): Mesh {
        switch (weaponKey) {
            case 'shaoxin':
            case 'weapon-shaoxin':
                return this.voxelMeshes.weaponShaoxin ?? this.voxelMeshes.weaponBushaoxin!;
            case 'hangbao':
            case 'weapon-hangbao':
                return this.voxelMeshes.weaponHangbao ?? this.voxelMeshes.weaponBushaoxin!;
            case 'hongwen':
            case 'weapon-hongwen':
                return this.voxelMeshes.weaponHongwen ?? this.voxelMeshes.weaponBushaoxin!;
            case 'dajieguo':
            case 'weapon-dajieguo':
                return this.voxelMeshes.weaponDajieguo ?? this.voxelMeshes.weaponBushaoxin!;
            default:
                return this.voxelMeshes.weaponBushaoxin!;
        }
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
        live: Set<string>,
    ) {
        void frames;
        this.placeVoxelMesh(
            id, this.heroVoxelMesh(heroKey),
            x, groundY, z,
            scale, scale, scale, pitch, yaw, roll,
            '#ffffff', false, live,
        );
    }

    private syncSquad(model: ZombieGateModel, px: number, live: Set<string>, frames: ArtFrames) {
        const playing = model.phase === 'playing';
        const heroKey = model.heroId || model.heroAsset || 'fish';
        const shadowTex = this.pixelTexs.shadow!;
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

        this.placeGroundShadow('player-sh', px, ROAD_TOP_Y + 0.006, 0.15, 1.15 - leaderBob * 1.2, 0.54, shadowTex, live);
        this.placeHeroActor(
            'player', heroKey, frames,
            px, ROAD_TOP_Y + 0.01 + leaderBob, 0.15,
            1, pitch, yaw, roll,
            live,
        );
        const weaponKey = model.weaponId || model.weaponAsset || 'bushaoxin';
        const firing = playing && model.muzzles.length > 0;
        const recoilZ = firing ? 0.09 : 0;
        const wpScale = 0.56 + model.weaponTier * 0.05;
        const wpOffsetX = playing || model.phase === 'lost' ? -0.48 : -0.52;
        const wpOffsetZ = playing ? 0.34 - recoilZ : 0.04;
        const wpYaw = playing || model.phase === 'lost' ? yaw - 90 : yaw - 32;
        const wpPitch = playing || model.phase === 'lost' ? 0 : 8;
        const wpRoll = playing ? (firing ? -9 : -2) : -10;
        this.placeVoxelMesh(
            'player-weapon', this.weaponVoxelMesh(weaponKey),
            px + wpOffsetX, ROAD_TOP_Y + 0.34 + leaderBob, wpOffsetZ,
            wpScale, wpScale, wpScale,
            wpPitch, wpYaw, wpRoll,
            '#ffffff', firing, live,
        );

        const followers = playing || model.phase === 'intro'
            ? Math.min(SQUAD_OFFSETS.length, Math.max(0, model.unitCount - 1))
            : 0;
        const fScale = 0.48;
        for (let i = 0; i < SQUAD_OFFSETS.length; i++) {
            if (i >= followers) continue;
            const spot = SQUAD_OFFSETS[i];
            const fx = px + spot[0];
            const fz = 0.15 + spot[1];
            const phase = model.clock * 10.5 + (i + 1) * 0.85;
            const fBob = playing ? Math.abs(Math.sin(phase)) * 0.05 : 0;
            const fRoll = playing ? Math.cos(phase) * 3 : 0;
            this.placeGroundShadow(`squad-sh-${i}`, fx, ROAD_TOP_Y + 0.006, fz, 0.54, 0.28, shadowTex, live);
            this.placeHeroActor(
                `squad-${i}`, heroKey, frames,
                fx, ROAD_TOP_Y + 0.01 + fBob, fz,
                fScale, pitch * 0.8, yaw, fRoll,
                live,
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
        id: string,
        kind: VoxelGateKind,
        x: number,
        z: number,
        clock: number,
        dim: boolean,
        flash: boolean,
        approaching: boolean,
        live: Set<string>,
    ) {
        const shadowTex = this.pixelTexs.shadow!;
        const { arch, glow, fxColor } = this.gateMeshes(kind);
        const tint = flash ? '#fff6bd' : dim ? '#5a6b7a' : '#ffffff';

        this.placeVoxelMesh(id, arch, x, ROAD_TOP_Y + 0.01, z, 1, 1, 1, 0, 0, 0, tint, flash, live);
        this.placeGroundShadow(`${id}-sh-l`, x + 0.84, ROAD_TOP_Y + 0.006, z, 0.54, 0.30, shadowTex, live);
        this.placeGroundShadow(`${id}-sh-r`, x - 0.84, ROAD_TOP_Y + 0.006, z, 0.54, 0.30, shadowTex, live);

        if (dim) return;

        const pulse = 0.5 + 0.5 * Math.sin(clock * (approaching ? 9.5 : 4.2) + x);
        const glowIntensity = flash ? 3.2 : approaching ? 1.55 + pulse * 0.65 : 1.05 + pulse * 0.45;
        this.placeAdditiveMesh(
            `${id}-glow`, glow,
            x, ROAD_TOP_Y + 0.01, z,
            1, 1, 1, 0, 0, 0,
            flash ? '#fff8cc' : '#ffffff', glowIntensity, live,
        );

        const curtainIntensity = flash ? 2.6 : approaching ? 1.35 + pulse * 0.5 : 0.72 + pulse * 0.25;
        const curtainW = flash ? 1.56 : 1.36;
        const curtainH = flash ? 1.28 : 1.12;
        this.placeScrollingAddQuad(
            `${id}-curtain`, x, ROAD_TOP_Y + curtainH * 0.5 + 0.02, z,
            curtainW, curtainH, this.pixelTexs.gateCurtain!,
            flash ? '#fff6bd' : fxColor, 1, 1.4, 0, -clock * 1.45,
            curtainIntensity, live,
        );

        const padIntensity = approaching ? 1.5 + pulse * 0.55 : 0.58 + pulse * 0.18;
        const padW = approaching ? 2.0 : 1.65;
        const padH = approaching ? 0.82 : 0.58;
        this.placeScrollingAddQuad(
            `${id}-pad`, x, ROAD_TOP_Y + 0.012, z,
            padW, padH, this.pixelTexs.lampGlow!,
            fxColor, 1, 1, 0, 0,
            padIntensity, live, -90, 180, 0,
        );
    }

    private placeCrateFx(
        id: string,
        tier: 0 | 1 | 2,
        x: number,
        y: number,
        z: number,
        scale: number,
        yaw: number,
        clock: number,
        hpRatio: number,
        flash: boolean,
        live: Set<string>,
    ) {
        const crateMesh = tier === 0
            ? this.voxelMeshes.crate0!
            : tier === 1 ? this.voxelMeshes.crate1! : this.voxelMeshes.crate2!;
        const glowMesh = tier === 0
            ? this.voxelMeshes.crateGlow0!
            : tier === 1 ? this.voxelMeshes.crateGlow1! : this.voxelMeshes.crateGlow2!;
        const weaponColor = WEAPONS[tier]?.color ?? '#7fd0ff';

        this.placeVoxelMesh(id, crateMesh, x, y, z, scale, scale, scale, 0, yaw, 0, '#ffffff', flash, live);

        const lowHp = hpRatio < 0.35;
        const pulseSpeed = lowHp ? 13 : 4.2 + tier * 0.8;
        const pulse = 0.5 + 0.5 * Math.sin(clock * pulseSpeed + x);
        const glowScale = scale * (1 + (flash ? 0.05 : pulse * 0.02));
        const glowIntensity = flash ? 3.0 : (1.15 + tier * 0.28) + pulse * (lowHp ? 0.95 : 0.45);
        this.placeAdditiveMesh(
            `${id}-glow`, glowMesh,
            x, y, z,
            glowScale, glowScale, glowScale, 0, yaw, 0,
            flash ? '#ffffff' : '#ffffff', glowIntensity, live,
        );

        const beamH = (1.85 + tier * 0.38) * scale;
        const beamW = (1.12 + tier * 0.14) * scale;
        const beamIntensity = flash ? 2.4 : (0.62 + tier * 0.22) + pulse * 0.25;
        const beamY = y + beamH * 0.48;
        const beamOy = -clock * (1.4 + tier * 0.35);
        this.placeScrollingAddQuad(
            `${id}-beam-a`, x, beamY, z,
            beamW, beamH, this.pixelTexs.energyBeam!,
            flash ? '#ffffff' : weaponColor, 1, 1.35, 0, beamOy,
            beamIntensity, live, 0, 45, 0,
        );
        this.placeScrollingAddQuad(
            `${id}-beam-b`, x, beamY, z,
            beamW, beamH, this.pixelTexs.energyBeam!,
            flash ? '#ffffff' : weaponColor, 1, 1.35, 0, beamOy - 0.35,
            beamIntensity, live, 0, 135, 0,
        );

        const auraScale = (1.65 + tier * 0.22) * scale * (0.94 + pulse * 0.1);
        this.placeScrollingAddQuad(
            `${id}-aura`, x, ROAD_TOP_Y + 0.012, z,
            auraScale, auraScale * 0.62, this.pixelTexs.lampGlow!,
            weaponColor, 1, 1, 0, 0,
            flash ? 2.0 : 0.82 + tier * 0.18 + pulse * 0.28, live, -90, 180, 0,
        );
    }

    private syncGates(model: ZombieGateModel, live: Set<string>) {
        for (const gate of model.gates) {
            const z = (gate.row - model.playerY) * ROW_Z;
            if (z < -1.2 || z > 35) continue;
            const id = `gate-${gate.id}`;
            const flash = gate.resolveFlash > 0 || (gate.hitFlash ?? 0) > 0;
            const dim = gate.resolved && !flash;
            const x = laneX(gate.lane);
            const approaching = !gate.resolved && gate.row - model.playerY < 6 && gate.row >= model.playerY - 0.15 && gate.lane === model.playerCol;

            this.placeGateFx(id, gate.kind, x, z, model.clock, dim, flash, approaching, live);
            this.placeLabel(id, gate.label, x, 1.41, z);
            if (!gate.resolved && (gate.charge ?? 0) > 0 && (gate.chargeStep ?? 0) > 0) {
                const ratio = Math.min(1, (gate.charge ?? 0) / (gate.chargeStep ?? 1));
                this.placeHpBar(`gate-charge-${gate.id}`, x, ROAD_TOP_Y + 1.98, z, 1.05, ratio, '#ffe566', live);
            }
        }
    }

    private syncCrates(model: ZombieGateModel, live: Set<string>) {
        const shadowTex = this.pixelTexs.shadow!;
        for (const crate of model.weaponCrates) {
            const z = (crate.y - model.playerY) * ROW_Z;
            if (z < -1.2 || z > 35) continue;
            const tier = Math.max(0, Math.min(2, crate.tier)) as 0 | 1 | 2;
            const weapon = WEAPONS[crate.tier] ?? WEAPONS[1];
            const x = laneX(crate.lane);
            const flash = crate.hitFlash > 0;
            const scale = flash ? 1.08 : 1.0;
            const bob = Math.sin(model.clock * 3.2 + crate.id) * 0.04;
            const yaw = Math.sin(model.clock * 1.8 + crate.id) * 14;
            const hpRatio = crate.hp / Math.max(1, crate.maxHp);

            this.placeGroundShadow(`crate-sh-${crate.id}`, x, ROAD_TOP_Y + 0.006, z, 1.25, 0.72, shadowTex, live);
            this.placeCrateFx(
                `crate-${crate.id}`, tier,
                x, ROAD_TOP_Y + 0.06 + bob, z,
                scale, yaw, model.clock, hpRatio, flash, live,
            );
            this.placeHpBar(`crate-hp-${crate.id}`, x, ROAD_TOP_Y + 1.56 + bob, z, 1.15, hpRatio, weapon.color, live);
        }
    }

    private syncEnemies(model: ZombieGateModel, live: Set<string>) {
        const squirrelMesh = this.voxelMeshes.squirrel!;
        const shadowTex = this.pixelTexs.shadow!;
        const aggroTex = this.pixelTexs.aggro!;
        const glowTex = this.pixelTexs.lampGlow!;

        for (const enemy of model.enemies) {
            const z = (enemy.y + (enemy.bobY ?? 0) - model.playerY) * ROW_Z;
            if (z < -1.5 || z > 36) continue;
            const def = resolveEnemyDef(enemy.kind);
            const baseScale = def.scale ?? 1.0;
            const baseSize = 1.22 * baseScale;
            const windupFlash = enemy.dashState === 'windup' && Math.sin(model.clock * 28) > 0;
            const flash = enemy.hitFlash > 0 || windupFlash;
            const scale = flash ? baseScale * 1.07 : baseScale;
            const x = laneX(enemy.displayLane) + (enemy.ox + (enemy.bobX ?? 0)) * 0.55;
            const hopLift = Math.max(0, enemy.bobY ?? 0) * 0.9;
            const y = ROAD_TOP_Y + 0.01 + hopLift;
            const shScale = Math.max(0.65, 1 - hopLift * 1.4);
            const yaw = Math.sin(model.clock * 3.2 + enemy.id) * 6;
            const pitch = enemy.dashState === 'dashing'
                ? 18
                : enemy.state === 'chase' ? 6 + Math.sin(model.clock * 14 + enemy.id) * 4 : 0;
            const roll = (enemy.bobX ?? 0) * 40;

            if (enemy.kind === 'elite') {
                const pulse = 1 + Math.sin(model.clock * 6) * 0.1;
                this.placeScrollingAddQuad(
                    `enemy-elite-aura-${enemy.id}`, x, ROAD_TOP_Y + 0.016, z,
                    2.6 * pulse, 1.5 * pulse, glowTex, '#ffd65a', 1, 1, 0, 0,
                    1.2, live, -90, 180, 0,
                );
            }
            if (enemy.dashState === 'windup' || enemy.dashState === 'dashing') {
                const laneWorldX = laneX(enemy.lane);
                const stripLen = Math.max(2.5, Math.min(10, z));
                this.placeScrollingAddQuad(
                    `enemy-dash-lane-${enemy.id}`, laneWorldX, ROAD_TOP_Y + 0.014, z * 0.5,
                    1.55, stripLen, glowTex, '#ff4848', 1, 1, 0, 0,
                    enemy.dashState === 'windup' ? 1.5 : 0.9, live, -90, 180, 0,
                );
            }

            this.placeGroundShadow(`enemy-sh-${enemy.id}`, x, ROAD_TOP_Y + 0.006, z, baseSize * 0.78 * shScale, baseSize * 0.38 * shScale, shadowTex, live);
            this.placeVoxelMesh(
                `enemy-${enemy.id}`, squirrelMesh,
                x, y, z,
                scale, scale, scale, pitch, yaw, roll,
                def.tint, flash, live,
            );

            if (enemy.state === 'chase') {
                this.placeQuad(`aggro-${enemy.id}`, x, y + baseSize * 1.14, z, 0.34, 0.44, aggroTex, def.tint, live, false);
            }
            if (enemy.kind === 'tank' || enemy.kind === 'elite' || enemy.hp < enemy.maxHp) {
                const ratio = Math.max(0, enemy.hp / enemy.maxHp);
                const barY = y + baseSize * 1.04 + (enemy.state === 'chase' ? 0.34 : 0.06);
                const barFill = enemy.kind === 'elite' ? '#ffd65a' : ratio < 0.35 ? '#ff5050' : '#ff9a4d';
                this.placeHpBar(`enemy-hp-${enemy.id}`, x, barY, z, baseSize * 0.85, ratio, barFill, live);
            }
        }
    }

    private syncEnemyProjectiles(model: ZombieGateModel, live: Set<string>) {
        const shotMesh = this.voxelMeshes.shot!;
        const glowTex = this.pixelTexs.lampGlow!;
        for (let i = 0; i < model.enemyProjectiles.length; i++) {
            const p = model.enemyProjectiles[i];
            const z = (p.y - model.playerY) * ROW_Z;
            if (z < -1 || z > 35) continue;
            const x = laneX(p.lane);
            this.placeVoxelMesh(
                `eproj-${p.id}`, shotMesh,
                x, 0.72, z,
                1.35, 1.35, 1.35, 0, 180, 0,
                p.color, true, live,
            );
            this.placeQuad(`eproj-glow-${p.id}`, x, 0.72, z, 0.75, 0.75, glowTex, p.color, live, false);
        }
    }

    private syncSkillFx(model: ZombieGateModel, px: number, live: Set<string>) {
        const glowTex = this.pixelTexs.lampGlow!;
        const curtainTex = this.pixelTexs.gateCurtain!;
        if (model.shieldTimer > 0) {
            const pulse = 1 + Math.sin(model.clock * 10) * 0.06;
            this.placeScrollingAddQuad(
                'skill-shield-pad', px, ROAD_TOP_Y + 0.018, 0.15,
                2.8 * pulse, 2.0 * pulse, glowTex, '#64f5ec', 1, 1, 0, 0,
                1.5, live, -90, 180, 0,
            );
            this.placeScrollingAddQuad(
                'skill-shield-wall', px, 0.92, 1.15,
                2.0, 1.1, curtainTex, '#64f5ec', 1, 1.2, 0, -model.clock * 2.2,
                1.3, live,
            );
        }
        if (model.focusTimer > 0 || model.feverActive) {
            const pulse = 1 + Math.sin(model.clock * 14) * 0.08;
            const tint = model.focusTimer > 0 ? '#ffe566' : '#ff9a4d';
            this.placeScrollingAddQuad(
                'skill-power-aura', px, ROAD_TOP_Y + 0.015, 0.15,
                2.4 * pulse, 1.65 * pulse, glowTex, tint, 1, 1, 0, 0,
                1.35, live, -90, 180, 0,
            );
        }
        if (model.waveFxTimer > 0) {
            const waveCfg = BATTLE_CONFIG.skills.wave;
            const prog = 1 - model.waveFxTimer / waveCfg.fxDuration;
            const waveZ = (0.4 + prog * waveCfg.range) * ROW_Z;
            this.placeScrollingAddQuad(
                'skill-wave-wall', 0, 1.15, waveZ,
                7.2, 2.2, curtainTex, '#64f5ec', 2, 1.4, 0, -model.clock * 3.5,
                2.2 * (1 - prog * 0.5), live,
            );
            this.placeScrollingAddQuad(
                'skill-wave-floor', 0, ROAD_TOP_Y + 0.02, waveZ,
                7.2, 2.8, glowTex, '#64f5ec', 1, 1, 0, 0,
                1.7 * (1 - prog * 0.5), live, -90, 180, 0,
            );
        }
    }

    private syncCombatFx(model: ZombieGateModel, live: Set<string>) {
        const shotMesh = this.voxelMeshes.shot!;
        const muzzleTex = this.pixelTexs.muzzle!;
        const sparkTex = this.pixelTexs.spark!;
        const customColor = model.weaponColor || '';

        for (let i = 0; i < model.muzzles.length; i++) {
            const m = model.muzzles[i];
            const weapon = WEAPONS[m.tier] ?? WEAPONS[0];
            const shotColor = customColor || weapon.color;
            const t = m.life / m.maxLife;
            const z = (m.y - model.playerY) * ROW_Z;
            const w = (0.72 + m.tier * 0.22) * (0.7 + t * 0.5);
            this.placeQuad(`muzzle-slot-${i}`, laneX(m.col), 0.78, z, w, w * 0.68, muzzleTex, shotColor, live, false);
        }

        for (let i = 0; i < model.shots.length; i++) {
            const shot = model.shots[i];
            const progress = 1 - shot.life / shot.maxLife;
            const fromX = laneX(shot.fromCol);
            const toX = laneX(shot.toCol);
            const fromZ = (shot.fromY - model.playerY) * ROW_Z;
            const toZ = (shot.toY - model.playerY) * ROW_Z;
            const x = fromX + (toX - fromX) * progress;
            const z = fromZ + (toZ - fromZ) * progress;
            const yaw = Math.atan2(toX - fromX, toZ - fromZ) * 180 / Math.PI;
            const weapon = WEAPONS[shot.tier] ?? WEAPONS[0];
            const shotColor = customColor || weapon.color;
            const scale = 0.88 + shot.tier * 0.26;
            this.placeVoxelMesh(
                `shot-slot-${i}`, shotMesh,
                x, 0.82, z,
                scale, scale, scale * 1.2, 0, yaw, 0,
                shotColor, true, live,
            );

            if (shot.life / shot.maxLife > 0.35) {
                const sp = (0.55 + shot.tier * 0.16) * (shot.life / shot.maxLife);
                this.placeQuad(`spark-slot-${i}`, toX, 0.84, toZ - 0.12, sp, sp, sparkTex, shotColor, live, false);
            }
        }
    }

    private syncAmbientMotesAt(clock: number, live: Set<string>) {
        const glowTex = this.pixelTexs.lampGlow!;
        for (let i = 0; i < 12; i++) {
            const phase = (clock * (0.28 + (i % 3) * 0.09) + i * 0.37) % 1;
            const x = Math.sin(i * 2.1 + clock * 0.6) * 3.6;
            const y = 0.6 + phase * 3.6;
            const z = 3 + ((i * 2.9 + (1 - phase) * 4) % 28);
            const s = 0.14 + (i % 3) * 0.04;
            this.placeQuad(`mote-${i}`, x, y, z, s, s, glowTex, i % 2 === 0 ? '#7ae8e2' : '#ffe89e', live, false);
        }
    }

    private syncFeedback(model: ZombieGateModel) {
        const maxCount = Math.min(model.feedback.length, 16);
        let used = 0;
        for (let i = 0; i < maxCount; i++) {
            const f = model.feedback[model.feedback.length - 1 - i];
            const z = (f.y - model.playerY) * ROW_Z;
            if (z < -0.5 || z > 32) continue;
            const label = this.ensureFeedbackLabel(used);
            const t = Math.max(0, Math.min(1, f.life / f.maxLife));
            const rise = (1 - t) * (f.kind === 'damage' ? 0.65 : 0.85);
            const worldPos = new Vec3(laneX(f.col), 1.48 + rise, z);
            const out = new Vec3();
            this.camera.convertToUINode(worldPos, this.uiRoot, out);

            label.node.active = true;
            label.node.setPosition(out);
            label.string = f.text;
            label.fontSize = f.kind === 'damage' ? 24 : f.kind === 'gate' ? 30 : 26;
            label.lineHeight = label.fontSize * 1.2;
            const fill = f.kind === 'damage' ? '#ffe566' : f.good ? '#9dffb0' : '#ff8f8f';
            const color = new Color().fromHEX(fill);
            color.a = Math.round(Math.min(1, t * 1.5) * 255);
            label.color = color;
            used++;
        }
        this.hideFeedbackLabels(used);
    }

    private ensureFeedbackLabel(index: number): Label {
        if (this.feedbackLabels[index]) return this.feedbackLabels[index];
        const node = new Node(`track-fb-${index}`);
        node.layer = Layers.Enum.UI_2D;
        node.addComponent(UITransform).setContentSize(220, 48);
        this.uiRoot.addChild(node);
        const label = node.addComponent(Label);
        label.isBold = true;
        label.horizontalAlign = HorizontalTextAlignment.CENTER;
        label.verticalAlign = VerticalTextAlignment.CENTER;
        label.fontFamily = 'Arial Black, Impact, Microsoft YaHei, sans-serif';
        this.feedbackLabels[index] = label;
        return label;
    }

    private hideFeedbackLabels(fromIndex: number) {
        for (let i = fromIndex; i < this.feedbackLabels.length; i++) {
            const l = this.feedbackLabels[i];
            if (l?.node?.isValid) l.node.active = false;
        }
    }

    private placeHpBar(id: string, x: number, y: number, z: number, width: number, ratio: number, fillHex: string, live: Set<string>) {
        const r = Math.max(0, Math.min(1, ratio));
        this.placeFlatRect(`${id}-bg`, x, y, z, width + 0.06, 0.12, '#141414', live);
        if (r > 0) {
            const fillW = width * r;
            this.placeFlatRect(`${id}-fg`, x + (width - fillW) * 0.5, y, z - 0.01, fillW, 0.07, fillHex, live);
        }
    }

    private placeFlatRect(id: string, x: number, y: number, z: number, w: number, h: number, hex: string, live: Set<string>) {
        live.add(id);
        const actor = this.ensureActor(id, this.quadMesh);
        actor.node.active = true;
        actor.node.setPosition(x, y, z);
        actor.node.setScale(-w, -h, 1);
        actor.node.setRotationFromEuler(0, 180, 0);
        actor.renderer.mesh = this.quadMesh;
        actor.renderer.material = this.colorMat(hex);
    }

    private placeGroundShadow(id: string, x: number, y: number, z: number, w: number, h: number, tex: Texture2D, live: Set<string>) {
        live.add(id);
        const actor = this.ensureActor(id, this.quadMesh);
        actor.node.active = true;
        actor.node.setPosition(x, y, z);
        actor.node.setScale(w, h, 1);
        actor.node.setRotationFromEuler(-90, 180, 0);
        actor.renderer.mesh = this.quadMesh;
        actor.renderer.material = this.spriteMat(`shadow|${tex.name}`, tex, '#ffffff', false, false);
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
        live: Set<string>,
    ) {
        live.add(id);
        const actor = this.ensureActor(id, mesh);
        actor.node.active = true;
        actor.node.setPosition(x, y, z);
        actor.node.setScale(sx, sy, sz);
        actor.node.setRotationFromEuler(rx, ry, rz);
        actor.renderer.mesh = mesh;
        actor.renderer.material = this.vertexMat(tint, bright);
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
        live: Set<string>,
    ) {
        live.add(id);
        const actor = this.ensureActor(id, mesh);
        actor.node.active = true;
        actor.node.setPosition(x, y, z);
        actor.node.setScale(sx, sy, sz);
        actor.node.setRotationFromEuler(rx, ry, rz);
        actor.renderer.mesh = mesh;
        actor.renderer.material = this.additiveVertexMat(id, tint, intensity);
    }

    private placeScrollingAddQuad(
        id: string,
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
        live: Set<string>,
        rotX = 0,
        rotY = 180,
        rotZ = 0,
    ) {
        live.add(id);
        const actor = this.ensureActor(id, this.quadMesh);
        actor.node.active = true;
        actor.node.setPosition(x, y, z);
        actor.node.setScale(-w, -h, 1);
        actor.node.setRotationFromEuler(rotX, rotY, rotZ);
        actor.renderer.mesh = this.quadMesh;
        actor.renderer.material = this.additiveScrollMat(id, tex, tint, tx, ty, ox, oy, intensity);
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
        live: Set<string>,
        depthWrite: boolean,
        fallbackHex = '#4aa3ff',
        rotX = 0,
        rotZ = 0,
        bright = false,
    ) {
        live.add(id);
        const actor = this.ensureActor(id, this.quadMesh);
        actor.node.active = true;
        actor.node.setPosition(x, y, z);
        actor.node.setScale(-w, -h, 1);
        actor.node.setRotationFromEuler(rotX, 180, rotZ);
        actor.renderer.mesh = this.quadMesh;
        if (tex) {
            const matKey = `${tex.name || tex.uuid || 'tex'}|${tint}|${depthWrite ? 1 : 0}|${bright ? 1 : 0}`;
            actor.renderer.material = this.spriteMat(matKey, tex, tint, depthWrite, bright);
        } else {
            actor.renderer.material = this.colorMat(fallbackHex);
        }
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

    private addMeshChild(
        parent: Node, name: string, mesh: Mesh, mat: Material,
        x: number, y: number, z: number, rotY: number,
    ): Node {
        const node = new Node(name);
        node.layer = Layers.Enum.DEFAULT;
        parent.addChild(node);
        node.setPosition(x, y, z);
        node.setRotationFromEuler(0, rotY, 0);
        const renderer = node.addComponent(MeshRenderer);
        renderer.mesh = mesh;
        renderer.material = mat;
        return node;
    }

    private frameTex(frame: SpriteFrame | null | undefined): Texture2D | null {
        const tex = (frame?.texture as Texture2D | undefined) ?? null;
        if (tex && typeof tex.setFilters === 'function') {
            tex.setFilters(Texture2D.Filter.NEAREST, Texture2D.Filter.NEAREST);
        }
        return tex;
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
            label.fontSize = 28;
            label.lineHeight = 32;
            label.isBold = true;
            label.color = new Color(255, 246, 232, 255);
            label.horizontalAlign = HorizontalTextAlignment.CENTER;
            label.verticalAlign = VerticalTextAlignment.CENTER;
            label.fontFamily = 'Arial Black, Impact, Microsoft YaHei, sans-serif';
            actor.label = label;
        }
        actor.label.node.active = true;
        actor.label.string = text;
        const out = new Vec3();
        this.camera.convertToUINode(new Vec3(x, y, z), this.uiRoot, out);
        actor.label.node.setPosition(out);
        const top = this.camera.convertToUINode(new Vec3(x, y + 0.22, z), this.uiRoot);
        const scale = Math.min(1.6, Math.max(0.32, Math.abs(top.y - out.y) / 28));
        actor.label.node.setScale(scale, scale, 1);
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

    private additiveVertexMat(key: string, tintHex: string, intensity: number): Material {
        let mat = this.fxMats.get(key);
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
            this.fxMats.set(key, mat);
        }
        mat.setProperty('mainColor', new Color().fromHEX(tintHex));
        mat.setProperty('colorScale', new Vec3(intensity, intensity, intensity));
        return mat;
    }

    private additiveScrollMat(
        key: string,
        tex: Texture2D,
        tintHex: string,
        tx: number,
        ty: number,
        ox: number,
        oy: number,
        intensity: number,
    ): Material {
        let mat = this.fxMats.get(key);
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
            this.fxMats.set(key, mat);
        }
        mat.setProperty('mainTexture', tex);
        mat.setProperty('mainColor', new Color().fromHEX(tintHex));
        mat.setProperty('tilingOffset', new Vec4(tx, ty, ox, oy));
        mat.setProperty('colorScale', new Vec3(intensity, intensity, intensity));
        return mat;
    }
}
