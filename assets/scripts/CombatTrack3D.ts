/**
 * Subway-style 3D track. Rules stay in ZombieGateModel.
 * Characters are camera-facing quads using the existing pixel sprites.
 */
import {
    Camera, Color, gfx, HorizontalTextAlignment, Label, Layers, Material, MeshRenderer,
    Node, primitives, SpriteFrame, UITransform, utils, Vec3, VerticalTextAlignment,
} from 'cc';
import { ZombieGateModel, ZG_RULES, WEAPONS } from './ZombieGateModel';

/** Lane 0 is screen-left. This camera shows world +X on the left, so left lane uses +X. */
const LANE_X = [2.15, 0, -2.15];
const ROW_Z = 2.35;
/** Nine columns across. Each lane is three columns, cells meet edge to edge. */
const COL_COUNT = 9;
const LANE_SPAN = 2.15;
const COL_W = LANE_SPAN / 3;
const ROAD_ROWS = 16;
const CELL_COLOR = ['#3a4c5c', '#283642', '#41566a', '#2e3d4c', '#3a4c5c', '#283642'];

type ArtFrames = Partial<Record<'fish' | 'squirrel', SpriteFrame>>;

function colX(col: number): number {
    const leftEdge = LANE_X[0] + LANE_SPAN * 0.5;
    return leftEdge - (col + 0.5) * COL_W;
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
    private root: Node;
    private camNode: Node;
    private camera: Camera;
    private uiRoot: Node;
    private quadMesh: ReturnType<typeof utils.createMesh> | null = null;
    private tileMesh: ReturnType<typeof utils.createMesh> | null = null;
    private actors = new Map<string, { node: Node; renderer: MeshRenderer; label?: Label }>();
    private bed: Node | null = null;
    private roads: Node[] = [];
    private roadRenderers: MeshRenderer[] = [];
    private roadParity: number[] = [];
    private colorMats = new Map<string, Material>();
    private spriteMats = new Map<string, Material>();
    private ready = false;

    constructor(scene: Node, uiRoot: Node) {
        this.uiRoot = uiRoot;
        this.root = new Node('CombatTrack3D');
        this.root.layer = Layers.Enum.DEFAULT;
        scene.addChild(this.root);

        this.camNode = new Node('TrackCamera');
        this.camNode.layer = Layers.Enum.DEFAULT;
        this.root.addChild(this.camNode);
        this.camera = this.camNode.addComponent(Camera);
        this.camera.projection = Camera.ProjectionType.PERSPECTIVE;
        this.camera.fov = 52;
        this.camera.near = 0.08;
        this.camera.far = 90;
        this.camera.clearFlags = Camera.ClearFlag.SOLID_COLOR;
        this.camera.clearColor = new Color(12, 20, 32, 255);
        this.camera.visibility = Layers.Enum.DEFAULT;
        this.camera.priority = 0;

        const uiCam = scene.getChildByName('UI Camera')?.getComponent(Camera);
        if (uiCam) {
            uiCam.clearFlags = Camera.ClearFlag.DEPTH_ONLY;
            uiCam.priority = 10;
        }

        try {
            this.quadMesh = utils.createMesh(primitives.quad());
            this.tileMesh = utils.createMesh(primitives.plane({ width: COL_W, length: ROW_Z, widthSegments: 1, lengthSegments: 1 }));
            this.ready = true;
        } catch (err) {
            console.error('CombatTrack3D mesh init failed', err);
        }

        if (this.ready) this.buildRoad();
    }

    setVisible(on: boolean) {
        this.root.active = on && this.ready;
    }

    sync(model: ZombieGateModel, frames: ArtFrames) {
        if (!this.ready) return;
        const show = model.phase === 'playing' || model.phase === 'intro'
            || model.phase === 'won' || model.phase === 'lost' || model.phase === 'ready';
        this.root.active = show;
        if (!show) return;

        const camLane = laneX(model.displayCol);
        this.camNode.setPosition(camLane, 3.55, -6.2);
        this.camNode.lookAt(new Vec3(camLane, 1.05, 9));
        this.layoutRoad(model.playerY);

        const live = new Set<string>();
        this.placeSprite('player', laneX(model.displayCol), 0.95, 0.15, 1.45, 1.45, frames.fish, '#4aa3ff', live);

        for (const gate of model.gates) {
            const z = (gate.row - model.playerY) * ROW_Z;
            if (z < -1.2 || z > 32) continue;
            const id = `gate-${gate.id}`;
            const fill = gate.resolved ? '#3a4650' : (gate.good ? '#248a52' : '#8e3a3a');
            this.placeSprite(id, laneX(gate.lane), 1.05, z, 1.7, 1.35, null, fill, live);
            this.placeLabel(id, gate.label, laneX(gate.lane), 1.05, z);
        }
        for (const crate of model.weaponCrates) {
            const z = (crate.y - model.playerY) * ROW_Z;
            if (z < -1.2 || z > 32) continue;
            const weapon = WEAPONS[crate.tier] ?? WEAPONS[1];
            this.placeSprite(`crate-${crate.id}`, laneX(crate.lane), 0.7, z, 1.05, 1.05, null, weapon.color, live);
        }
        for (const enemy of model.enemies) {
            const z = (enemy.y + (enemy.bobY ?? 0) - model.playerY) * ROW_Z;
            if (z < -1.5 || z > 34) continue;
            const size = enemy.kind === 'tank' ? 1.7 : 1.25;
            const x = laneX(enemy.displayLane) + (enemy.ox + (enemy.bobX ?? 0)) * 0.55;
            this.placeSprite(`enemy-${enemy.id}`, x, size * 0.5, z, size, size, frames.squirrel, '#c4a574', live);
        }
        for (const shot of model.shots) {
            const t = 1 - shot.life / shot.maxLife;
            const z = ((shot.fromY + (shot.toY - shot.fromY) * t) - model.playerY) * ROW_Z;
            const x = laneX(shot.fromCol + (shot.toCol - shot.fromCol) * t);
            const weapon = WEAPONS[shot.tier] ?? WEAPONS[0];
            this.placeSprite(`shot-${shot.id}`, x, 0.85, z, 0.22, 0.22, null, weapon.color, live);
        }

        for (const [id, actor] of this.actors) {
            if (live.has(id)) continue;
            actor.node.active = false;
            if (actor.label) actor.label.node.active = false;
        }
    }

    private buildRoad() {
        const bed = new Node('road-bed');
        bed.layer = Layers.Enum.DEFAULT;
        this.root.addChild(bed);
        const bedRenderer = bed.addComponent(MeshRenderer);
        bedRenderer.mesh = utils.createMesh(primitives.plane({
            width: COL_W * COL_COUNT,
            length: ROW_Z * ROAD_ROWS,
            widthSegments: 1,
            lengthSegments: 1,
        }));
        bedRenderer.material = this.colorMat('#1a2632');
        this.bed = bed;

        for (let i = 0; i < ROAD_ROWS; i++) {
            for (let col = 0; col < COL_COUNT; col++) {
                const node = new Node(`road-${i}-${col}`);
                node.layer = Layers.Enum.DEFAULT;
                this.root.addChild(node);
                const renderer = node.addComponent(MeshRenderer);
                renderer.mesh = this.tileMesh;
                renderer.material = this.colorMat(CELL_COLOR[0]);
                this.roads.push(node);
                this.roadRenderers.push(renderer);
                this.roadParity.push(-1);
            }
        }
    }

    private layoutRoad(playerY: number) {
        const base = Math.floor(playerY);
        const zStart = (base - 2 - playerY) * ROW_Z;
        this.bed?.setPosition(0, -0.02, zStart + ROW_Z * ROAD_ROWS * 0.5);
        for (let i = 0; i < ROAD_ROWS; i++) {
            const row = base - 2 + i;
            const z0 = (row - playerY) * ROW_Z;
            for (let col = 0; col < COL_COUNT; col++) {
                const idx = i * COL_COUNT + col;
                const node = this.roads[idx];
                node.active = true;
                node.setPosition(colX(col), 0.02, z0 + ROW_Z * 0.5);
                const lane = Math.floor(col / 3);
                const parity = (((row + col) % 2) + 2) % 2;
                const style = lane * 2 + parity;
                if (this.roadParity[idx] !== style) {
                    this.roadParity[idx] = style;
                    this.roadRenderers[idx].material = this.colorMat(CELL_COLOR[style]);
                }
            }
        }
    }

    private placeSprite(
        id: string,
        x: number,
        y: number,
        z: number,
        w: number,
        h: number,
        frame: SpriteFrame | null | undefined,
        fallback: string,
        live: Set<string>,
    ) {
        live.add(id);
        let actor = this.actors.get(id);
        if (!actor) {
            const node = new Node(id);
            node.layer = Layers.Enum.DEFAULT;
            this.root.addChild(node);
            const renderer = node.addComponent(MeshRenderer);
            renderer.mesh = this.quadMesh;
            actor = { node, renderer };
            this.actors.set(id, actor);
        }
        actor.node.active = true;
        actor.node.setPosition(x, y, z);
        // Quad UV v=0 is the top of the image, and this camera mirrors +X.
        // Negative X and Y put the head up and the left side on screen-left.
        actor.node.setScale(-w, -h, 1);
        actor.node.setRotationFromEuler(0, 180, 0);
        const tex = frame?.texture ?? null;
        if (tex) {
            const mat = this.spriteMat(id);
            mat.setProperty('mainTexture', tex);
            actor.renderer.material = mat;
        } else {
            actor.renderer.material = this.colorMat(fallback);
        }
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

    private spriteMat(id: string): Material {
        const cached = this.spriteMats.get(id);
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
                depthStencilState: { depthTest: true, depthWrite: false },
            },
        });
        this.spriteMats.set(id, mat);
        return mat;
    }
}
