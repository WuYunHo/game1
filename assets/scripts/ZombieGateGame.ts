import {
    _decorator, Color, Component, EventKeyboard, EventMouse, EventTouch, Graphics,
    HorizontalTextAlignment, ImageAsset, input, Input, KeyCode, Label, Layers, Node,
    resources, ResolutionPolicy, Sprite, SpriteFrame, sys, Texture2D, UITransform,
    VerticalTextAlignment, view, Widget,
} from 'cc';
import { ZombieGateModel, type SkillId } from './ZombieGateModel';
import {
    composeLeaderboardOverlay, composeZombieGate, controlCloseHit, controlIconHit, controlOptionHit,
    DrawCommand, getPlayHeight, colFromX, hitMovePad, leaderboardButtonHit, leaderboardCloseHit,
    movePadHit, pauseIconHit, setPlayHeight, SKILL_BAR, skillButtonHit, W, type ControlMode,
} from './ZombieGatePresentation';
import { LeaderboardRow, LeaderboardService } from './LeaderboardService';
import { buildFallbackClearedBoard, LB_UI } from './LeaderboardUi';
import { composeLoadingScreen, LOAD_UI } from './LoadingUi';
import { MOVE_PAD } from './MovePadUi';
import { COMBAT_HUD, CONTROL_MODE_KEY } from './CombatHudUi';
import { createClickButton, createHoldButton, placeUiButton, type UiButtonHandle } from './UiButton';
import { CombatTrack3D } from './CombatTrack3D';
import {
    composeOutOfMatchUi, heroShowcaseViewport, outOfMatchHitTargets, weaponShowcaseViewport,
    type ArchiveTab, type HeroTab, type OutOfMatchPage, type OutOfMatchState,
} from './OutOfMatchUi';
import { MetaProgressService } from './MetaProgressService';
import {
    computeMetaOverview, computeNextGoalHint, getHeroDef, getMaxUnlockedStage, isWeaponUnlocked,
    STAGES_PER_CHAPTER, type AffixId, type BlessingDef, type BlessingId, type HeroId,
    type RunSettlement, type TalentId, type WeaponId,
} from './RogueliteMeta';

const { ccclass } = _decorator;
type ArtKey = 'fish' | 'chatgpt-dragon' | 'claude-book' | 'gemini-cat' | 'grok-axe'
    | 'weapon-bushaoxin' | 'weapon-shaoxin' | 'weapon-hangbao' | 'weapon-hongwen' | 'weapon-dajieguo'
    | 'squirrel' | 'banner' | 'gate-add' | 'gate-sub' | 'gate-mul' | 'gate-div'
    | 'tunnel-paving' | 'coral-jade' | 'coral-rose';
type DrawNode = {
    node: Node;
    graphics?: Graphics;
    label?: Label;
    sprite?: Sprite;
    signature: string;
    poolKey: string;
    lastSibling: number;
};

/** Cocos adapter for the grid early-combat mode (no Boss). */
@ccclass('ZombieGateGame')
export class ZombieGateGame extends Component {
    private model = new ZombieGateModel();
    private drawNodes = new Map<string, DrawNode>();
    private nodePools = new Map<string, DrawNode[]>();
    private frames: Partial<Record<ArtKey, SpriteFrame>> = {};
    private artReady = false;
    private loadError = false;
    /** Boot screen until assets + min time + bar reach 100%. */
    private bootDone = false;
    private loadStartedAt = 0;
    private loadTarget = LOAD_UI.startProgress as number;
    private loadDisplay = LOAD_UI.startProgress as number;
    private assetsLoaded = 0;
    private assetsTotal = 3;
    private left = false;
    private right = false;
    private pointerDown = false;
    private laneCool = 0;
    private renderDirty = true;
    private readyRendered = false;
    private lastPhase = this.model.phase;
    private hover: { x: number; y: number } | null = null;
    private leaderboard = new LeaderboardService();
    private leaderboardOpen = false;
    private leaderboardRows: LeaderboardRow[] = [];
    private subContextNode: Node | null = null;
    private subContextShowTimer: ReturnType<typeof setTimeout> | null = null;
    private lbHitNode: Node | null = null;
    private lbCloseHitNode: Node | null = null;
    private lbToggleAt = 0;
    private moveLeftHitNode: Node | null = null;
    private moveRightHitNode: Node | null = null;
    private controlHitNode: Node | null = null;
    private pauseHitNode: Node | null = null;
    private controlOpt0Hit: Node | null = null;
    private controlOpt1Hit: Node | null = null;
    private controlCloseHitNode: Node | null = null;
    private skillHitNodes: (Node | null)[] = [null, null, null];
    private lastSkillAt = 0;
    /** True while a finger is down on a lane pad (blocks drag-to-lane). */
    private padPointer = false;
    private controlMode: ControlMode = 'buttons';
    private controlPopupOpen = false;
    private paused = false;
    private playHeight = 1280;
    private track: CombatTrack3D | null = null;
    private showcaseClock = 0;
    private meta = new MetaProgressService();
    private outPage: OutOfMatchPage = 'lobby';
    private lobbyInfoOpen = false;
    private stagePage = 0;
    private heroTab: HeroTab = 'roster';
    private previewHeroId: HeroId = 'fish';
    private previewWeaponId: WeaponId = 'bushaoxin';
    private previewYaw = 18;
    private previewPitch = 6;
    private previewUserRotated = false;
    private previewDragging = false;
    private previewDragMoved = false;
    private previewDragLast: { x: number; y: number } = { x: 0, y: 0 };
    private archiveTab: ArchiveTab = 'ach';
    private blessingOffer: BlessingDef[] = [];
    private activeRunContext: { stage: number; heroId: HeroId; affixes: AffixId[]; blessingId: BlessingId | null } | null = null;
    private lastSettlement: RunSettlement | null = null;
    private toastText = '';
    private toastTimer = 0;
    private resetConfirmPending = false;
    private outHitPool: UiButtonHandle[] = [];
    private outHitActions: string[] = [];
    private lastActionId = '';
    private lastActionAt = 0;

    onLoad() {
        // FIXED_WIDTH: fill left/right; grow height to match device (no letterbox bars).
        view.setDesignResolutionSize(720, 1280, ResolutionPolicy.FIXED_WIDTH);
        this.syncPlaySize();
        this.ensureCanvasWidget();
        this.controlMode = this.readControlMode();
        this.previewHeroId = this.meta.getState().selectedHero;
        this.previewWeaponId = this.meta.getState().selectedWeapon;
        this.stagePage = Math.floor((this.meta.getState().selectedStage - 1) / STAGES_PER_CHAPTER);
        this.track = new CombatTrack3D(this.node.scene, this.node);
        this.track.setVisible(false);
        this.ensureLeaderboardHitNodes();
        this.ensureMovePadHitNodes();
        this.ensureCombatHudHitNodes();
        this.syncOutOfMatchHitNodes();
        view.on('canvas-resize', this.onCanvasResize, this);
        input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
        input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.onTouchCancel, this);
        input.on(Input.EventType.MOUSE_DOWN, this.onMouseDown, this);
        input.on(Input.EventType.MOUSE_MOVE, this.onMouseMove, this);
        input.on(Input.EventType.MOUSE_UP, this.onMouseUp, this);
        input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.on(Input.EventType.KEY_UP, this.onKeyUp, this);
        this.loadStartedAt = Date.now();
        this.bootAssets();
    }

    private bootAssets() {
        const jobs: Array<{ key: ArtKey; path: string }> = [
            ...(['gate-add', 'gate-sub', 'gate-mul', 'gate-div', 'tunnel-paving', 'coral-jade', 'coral-rose',
                'chatgpt-dragon', 'claude-book', 'gemini-cat', 'grok-axe',
                'weapon-bushaoxin', 'weapon-shaoxin', 'weapon-hangbao', 'weapon-hongwen', 'weapon-dajieguo'] as const)
                .map(key => ({ key, path: 'art/' + key })),
            { key: 'banner', path: 'art/loading-banner' },
            { key: 'fish', path: 'art/deepseek-fish' },
            { key: 'squirrel', path: 'art/faker-squirrel' },
        ];
        this.assetsTotal = jobs.length;
        this.assetsLoaded = 0;
        this.loadDisplay = LOAD_UI.startProgress;
        this.loadTarget = LOAD_UI.startProgress;
        Promise.all(jobs.map((job) => this.loadFrame(job.key, job.path).then(
            () => this.onAssetLoaded(),
            (error) => {
                this.loadError = true;
                console.error('Zombie Gate: artwork failed to load', job.path, error);
                this.onAssetLoaded();
            },
        ))).then(() => {
            if (!this.isValid) return;
            this.artReady = true;
            this.loadTarget = 1;
            this.renderDirty = true;
        });
    }

    private onAssetLoaded() {
        if (!this.isValid) return;
        this.assetsLoaded = Math.min(this.assetsTotal, this.assetsLoaded + 1);
        const ratio = this.assetsLoaded / Math.max(1, this.assetsTotal);
        // Hold a little under 100% until min display time finishes.
        this.loadTarget = Math.max(this.loadTarget, Math.min(0.92, 0.12 + ratio * 0.8));
        this.renderDirty = true;
    }

    private onCanvasResize() {
        this.syncPlaySize();
        this.ensureCanvasWidget();
        this.layoutLeaderboardHitNodes();
        this.layoutMovePadHitNodes();
        this.layoutCombatHudHitNodes();
        this.syncOutOfMatchHitNodes();
        this.renderDirty = true;
        this.readyRendered = false;
    }

    private readControlMode(): ControlMode {
        try {
            const v = sys.localStorage.getItem(CONTROL_MODE_KEY);
            if (v === 'gesture' || v === 'buttons') return v;
        } catch { /* preview */ }
        return 'buttons';
    }

    private setControlMode(mode: ControlMode) {
        this.controlMode = mode;
        try { sys.localStorage.setItem(CONTROL_MODE_KEY, mode); } catch { /* preview */ }
        this.left = false;
        this.right = false;
        this.padPointer = false;
        this.layoutMovePadHitNodes();
        this.renderDirty = true;
    }

    private isFrozen(): boolean {
        return this.paused || this.controlPopupOpen;
    }

    private inCombat(): boolean {
        return this.model.phase === 'playing' || this.model.phase === 'intro';
    }

    /** Match presentation + node size to the actual FIXED_WIDTH visible height. */
    private syncPlaySize() {
        const visible = view.getVisibleSize();
        const h = Math.max(960, Math.round(visible.height));
        setPlayHeight(h);
        this.playHeight = getPlayHeight();
    }

    /** Stretch root to full visible area (width locked to 720 design). */
    private ensureCanvasWidget() {
        const h = this.playHeight;
        const ui = this.node.getComponent(UITransform);
        if (ui) ui.setContentSize(W, h);
        let widget = this.node.getComponent(Widget);
        if (!widget) widget = this.node.addComponent(Widget);
        widget.isAlignTop = true;
        widget.isAlignBottom = true;
        widget.isAlignLeft = true;
        widget.isAlignRight = true;
        widget.top = 0;
        widget.bottom = 0;
        widget.left = 0;
        widget.right = 0;
        widget.alignMode = Widget.AlignMode.ON_WINDOW_RESIZE;
        widget.updateAlignment();
        // Widget can clobber size — re-assert design size used by compose + hit tests.
        if (ui) ui.setContentSize(W, this.playHeight);
        this.layoutLeaderboardHitNodes();
        this.layoutMovePadHitNodes();
        this.layoutCombatHudHitNodes();
        this.syncOutOfMatchHitNodes();
    }

    /** UILocation is bottom-left / Y-up → compose top-left / Y-down. */
    private pointerToCompose(uiLoc: { x: number; y: number }): { x: number; y: number } {
        const h = this.node.getComponent(UITransform)?.contentSize.height || this.playHeight;
        return { x: uiLoc.x, y: h - uiLoc.y };
    }

    /** Raise a Button hit target above compose chrome. */
    private bringHitFront(node: Node | null, active: boolean) {
        if (!node?.isValid) return;
        node.active = active;
        if (active) node.setSiblingIndex(this.node.children.length - 1);
    }

    /** Real UI Button hits — all interactive plaques go through UiButton. */
    private ensureLeaderboardHitNodes() {
        if (!this.lbHitNode?.isValid) {
            this.lbHitNode = createClickButton(this.node, {
                name: 'LbOpenHit',
                width: LB_UI.buttonW + 36,
                height: LB_UI.buttonH + 36,
                onClick: () => { void this.toggleLeaderboard(); },
            }).node;
        }
        if (!this.lbCloseHitNode?.isValid) {
            this.lbCloseHitNode = createClickButton(this.node, {
                name: 'LbCloseHit',
                width: LB_UI.closeW + 24,
                height: LB_UI.closeH + 24,
                onClick: () => { if (this.leaderboardOpen) this.closeLeaderboard(); },
            }).node;
            this.lbCloseHitNode.active = false;
        }
        this.layoutLeaderboardHitNodes();
    }

    private layoutLeaderboardHitNodes() {
        const h = this.playHeight;
        if (this.lbHitNode?.isValid) {
            placeUiButton(this.lbHitNode, LB_UI.buttonX, LB_UI.buttonY, W, h);
            this.bringHitFront(this.lbHitNode, this.bootDone && this.inCombat());
        }
        if (this.lbCloseHitNode?.isValid) {
            const close = leaderboardCloseHit(h);
            placeUiButton(this.lbCloseHitNode, close.cx, close.cy, W, h);
            this.bringHitFront(this.lbCloseHitNode, this.bootDone && this.leaderboardOpen);
        }
    }

    private outOfMatchState(): OutOfMatchState {
        const save = this.meta.getState();
        return {
            page: this.outPage,
            lobbyInfoOpen: this.lobbyInfoOpen,
            stagePage: this.stagePage,
            heroTab: this.heroTab,
            previewHeroId: this.previewHeroId,
            previewWeaponId: this.previewWeaponId,
            archiveTab: this.archiveTab,
            meta: save,
            blessingOffer: this.blessingOffer,
            lastSettlement: this.lastSettlement,
            result: this.model.phase === 'won' ? 'won' : this.model.phase === 'lost' ? 'lost' : null,
            bestScore: save.stats.bestScore,
            selectedWeaponTier: save.equippedWeapon,
            score: this.model.score,
            kills: this.model.kills,
            peakUnits: this.model.peakUnits,
            elapsed: this.model.elapsed,
            controlMode: this.controlMode,
            resetConfirmPending: this.resetConfirmPending,
            toast: this.toastText || undefined,
            hasLive3dBackdrop: Boolean(this.track?.isReady()),
            clock: this.showcaseClock,
        };
    }

    private syncOutOfMatchHitNodes() {
        const activeOut = this.bootDone && !this.inCombat() && !this.leaderboardOpen;
        if (!activeOut) {
            for (const handle of this.outHitPool) {
                if (handle.node?.isValid) handle.node.active = false;
            }
            this.bringHitFront(this.lbCloseHitNode, this.bootDone && this.leaderboardOpen);
            return;
        }
        const hits = outOfMatchHitTargets(this.outOfMatchState(), this.playHeight);
        while (this.outHitPool.length < hits.length) {
            const idx = this.outHitPool.length;
            const handle = createClickButton(this.node, {
                name: `OutHit${idx}`,
                width: 100,
                height: 60,
                onClick: () => {
                    const actionId = this.outHitActions[idx];
                    if (actionId) this.handleOutOfMatchAction(actionId);
                },
            });
            this.outHitPool.push(handle);
        }
        for (let i = 0; i < this.outHitPool.length; i++) {
            const handle = this.outHitPool[i];
            if (!handle.node?.isValid) continue;
            if (i >= hits.length) {
                handle.node.active = false;
                continue;
            }
            const hit = hits[i];
            this.outHitActions[i] = hit.id;
            const bw = Math.max(24, hit.x1 - hit.x0);
            const bh = Math.max(24, hit.y1 - hit.y0);
            handle.setSize(bw, bh);
            placeUiButton(handle.node, (hit.x0 + hit.x1) * 0.5, (hit.y0 + hit.y1) * 0.5, W, this.playHeight);
            this.bringHitFront(handle.node, true);
        }
    }

    private showToast(msg: string) {
        this.toastText = msg;
        this.toastTimer = 2.4;
        this.renderDirty = true;
        this.readyRendered = false;
    }

    private startRogueliteRun(blessingId: BlessingId | null) {
        const save = this.meta.getState();
        const cfg = this.meta.buildRunConfig(blessingId);
        this.activeRunContext = {
            stage: cfg.stage,
            heroId: cfg.heroId,
            affixes: save.activeAffixes.slice(),
            blessingId: cfg.blessingId,
        };
        this.paused = false;
        this.controlPopupOpen = false;
        this.leaderboardOpen = false;
        this.lobbyInfoOpen = false;
        this.resetConfirmPending = false;
        this.toastText = '';
        this.toastTimer = 0;
        this.model.start(cfg.stage, { runMods: cfg.runMods });
        this.lastPhase = this.model.phase;
        this.readyRendered = false;
        this.renderDirty = true;
        this.layoutLeaderboardHitNodes();
        this.layoutCombatHudHitNodes();
        this.layoutMovePadHitNodes();
        this.syncOutOfMatchHitNodes();
    }

    private handleOutOfMatchAction(id: string) {
        if (!this.bootDone || this.inCombat()) return;
        const now = Date.now();
        if (id === this.lastActionId && now - this.lastActionAt < 120) return;
        this.lastActionId = id;
        this.lastActionAt = now;

        if (id === 'leaderboard') {
            void this.toggleLeaderboard();
            return;
        }
        if (id === 'toggle-lobby-info') {
            this.lobbyInfoOpen = !this.lobbyInfoOpen;
            this.renderDirty = true;
            this.readyRendered = false;
            this.syncOutOfMatchHitNodes();
            return;
        }
        if (this.outPage === 'lobby') this.lobbyInfoOpen = false;
        if (id === 'lobby' || id === 'stages' || id === 'archive' || id === 'settings' || id === 'help') {
            this.outPage = id;
            if (id === 'stages') {
                this.stagePage = Math.floor((this.meta.getState().selectedStage - 1) / STAGES_PER_CHAPTER);
            }
            if (id !== 'settings') this.resetConfirmPending = false;
        } else if (id === 'heroes') {
            if (this.outPage !== 'heroes') {
                this.previewHeroId = this.meta.getState().selectedHero;
                this.previewYaw = 18;
                this.previewPitch = 6;
                this.previewUserRotated = false;
            }
            this.outPage = 'heroes';
            this.resetConfirmPending = false;
        } else if (id === 'weapons' || id === 'armory' || id === 'hero-tab-armory') {
            if (this.outPage !== 'weapons') {
                this.previewWeaponId = this.meta.getState().selectedWeapon;
                this.previewYaw = 18;
                this.previewPitch = 6;
                this.previewUserRotated = false;
            }
            this.outPage = 'weapons';
            this.resetConfirmPending = false;
        } else if (id === 'talents' || id === 'hero-tab-talents') {
            this.outPage = 'heroes';
            this.heroTab = 'talents';
            this.resetConfirmPending = false;
        } else if (id === 'hero-tab-roster') {
            this.outPage = 'heroes';
            this.heroTab = 'roster';
        } else if (id.indexOf('preview-hero-') === 0) {
            this.previewHeroId = id.slice('preview-hero-'.length) as HeroId;
            this.previewYaw = 18;
            this.previewPitch = 6;
            this.previewUserRotated = false;
        } else if (id === 'deploy-hero') {
            const res = this.meta.selectHero(this.previewHeroId);
            this.showToast(res.message);
        } else if (id.indexOf('select-hero-') === 0) {
            const heroId = id.slice('select-hero-'.length) as HeroId;
            this.previewHeroId = heroId;
            const res = this.meta.selectHero(heroId);
            this.showToast(res.message);
        } else if (id.indexOf('preview-weapon-') === 0) {
            this.previewWeaponId = id.slice('preview-weapon-'.length) as WeaponId;
            this.previewYaw = 18;
            this.previewPitch = 6;
            this.previewUserRotated = false;
        } else if (id === 'weapon-primary') {
            const save = this.meta.getState();
            const res = isWeaponUnlocked(save, this.previewWeaponId)
                ? this.meta.equipWeapon(this.previewWeaponId)
                : this.meta.unlockWeapon(this.previewWeaponId);
            this.showToast(res.message);
        } else if (id === 'weapon-upgrade') {
            const res = this.meta.upgradeWeapon(this.previewWeaponId);
            this.showToast(res.message);
        } else if (id === 'back-lobby' || id === 'settings-close' || id === 'help-close' || id === 'result-home') {
            this.outPage = 'lobby';
            this.resetConfirmPending = false;
        } else if (id === 'start-flow' || id === 'result-retry') {
            this.blessingOffer = this.meta.rollOffer();
            this.outPage = 'blessing';
        } else if (id === 'reroll-blessing') {
            const res = this.meta.rerollBlessings();
            if (res.ok && res.offer) this.blessingOffer = res.offer;
            this.showToast(res.message);
        } else if (id === 'skip-blessing') {
            this.startRogueliteRun(null);
            return;
        } else if (id.indexOf('pick-blessing-') === 0) {
            const idx = Number(id.slice('pick-blessing-'.length));
            const chosen = this.blessingOffer[idx];
            this.startRogueliteRun(chosen ? chosen.id : null);
            return;
        } else if (id.indexOf('upgrade-talent-') === 0) {
            const res = this.meta.upgradeTalent(id.slice('upgrade-talent-'.length) as TalentId);
            this.showToast(res.message);
        } else if (id === 'respec-talents') {
            const res = this.meta.respecTalents();
            this.showToast(res.message);
        } else if (id.indexOf('weapon-primary-') === 0) {
            const key = id.slice('weapon-primary-'.length);
            const save = this.meta.getState();
            const res = isWeaponUnlocked(save, key)
                ? this.meta.equipWeapon(key)
                : this.meta.unlockWeapon(key);
            this.showToast(res.message);
        } else if (id.indexOf('weapon-upgrade-') === 0) {
            const key = id.slice('weapon-upgrade-'.length);
            const res = this.meta.upgradeWeapon(key);
            this.showToast(res.message);
        } else if (id === 'stage-page-prev') {
            this.stagePage = Math.max(0, this.stagePage - 1);
        } else if (id === 'stage-page-next') {
            const maxPage = Math.floor((getMaxUnlockedStage(this.meta.getState()) - 1) / STAGES_PER_CHAPTER) + 1;
            this.stagePage = Math.min(maxPage, this.stagePage + 1);
        } else if (id === 'stage-go-latest') {
            const latest = getMaxUnlockedStage(this.meta.getState());
            const res = this.meta.selectStage(latest);
            this.stagePage = Math.floor((latest - 1) / STAGES_PER_CHAPTER);
            this.showToast(res.message);
        } else if (id.indexOf('stage-action-') === 0) {
            const stageId = Number(id.slice('stage-action-'.length));
            const res = this.meta.selectStage(stageId);
            if (res.ok) {
                this.stagePage = Math.floor((stageId - 1) / STAGES_PER_CHAPTER);
            }
            this.showToast(res.message);
        } else if (id.indexOf('toggle-affix-') === 0) {
            const res = this.meta.toggleAffix(id.slice('toggle-affix-'.length) as AffixId);
            this.showToast(res.message);
        } else if (id === 'archive-tab-ach') {
            this.archiveTab = 'ach';
        } else if (id === 'archive-tab-bless') {
            this.archiveTab = 'bless';
        } else if (id.indexOf('unlock-blessing-') === 0) {
            const res = this.meta.unlockBlessing(id.slice('unlock-blessing-'.length) as BlessingId);
            this.showToast(res.message);
        } else if (id === 'quick-upgrade' || id === 'result-upgrade') {
            const target = computeNextGoalHint(this.meta.getState()).targetPage;
            if (target === 'talents') {
                this.outPage = 'heroes';
                this.heroTab = 'talents';
            } else if (target === 'weapons') {
                this.outPage = 'weapons';
                this.previewWeaponId = this.meta.getState().selectedWeapon;
                this.previewYaw = 18;
                this.previewPitch = 6;
                this.previewUserRotated = false;
            } else {
                this.outPage = target;
            }
        } else if (id === 'setting-0') {
            const next = this.controlMode === 'buttons' ? 'gesture' : 'buttons';
            this.setControlMode(next);
            this.showToast(next === 'gesture' ? '已切换：手势拖动' : '已切换：按钮换道');
        } else if (id === 'setting-reset') {
            if (!this.resetConfirmPending) {
                this.resetConfirmPending = true;
                this.showToast('再次点击以清空全部局外存档');
            } else {
                const res = this.meta.reset();
                this.resetConfirmPending = false;
                this.lastSettlement = null;
                this.stagePage = 0;
                this.previewHeroId = this.meta.getState().selectedHero;
                this.previewWeaponId = this.meta.getState().selectedWeapon;
                this.showToast(res.message);
            }
        }

        this.renderDirty = true;
        this.readyRendered = false;
        this.syncOutOfMatchHitNodes();
    }

    private ensureMovePadHitNodes() {
        if (!this.moveLeftHitNode?.isValid) {
            this.moveLeftHitNode = createHoldButton(this.node, {
                name: 'MoveLeftHit',
                width: MOVE_PAD.buttonW + 28,
                height: MOVE_PAD.buttonH + 28,
                onDown: () => { this.left = true; this.padPointer = true; this.renderDirty = true; },
                onUp: () => { this.left = false; this.padPointer = false; this.renderDirty = true; },
            }).node;
        }
        if (!this.moveRightHitNode?.isValid) {
            this.moveRightHitNode = createHoldButton(this.node, {
                name: 'MoveRightHit',
                width: MOVE_PAD.buttonW + 28,
                height: MOVE_PAD.buttonH + 28,
                onDown: () => { this.right = true; this.padPointer = true; this.renderDirty = true; },
                onUp: () => { this.right = false; this.padPointer = false; this.renderDirty = true; },
            }).node;
        }
        this.layoutMovePadHitNodes();
    }

    private layoutMovePadHitNodes() {
        const h = this.playHeight;
        const playing = this.bootDone
            && this.model.phase === 'playing'
            && !this.leaderboardOpen
            && !this.isFrozen()
            && this.controlMode === 'buttons';
        if (this.moveLeftHitNode?.isValid) {
            const hit = movePadHit('left', h);
            placeUiButton(this.moveLeftHitNode, hit.cx, hit.cy, W, h);
            this.bringHitFront(this.moveLeftHitNode, playing);
        }
        if (this.moveRightHitNode?.isValid) {
            const hit = movePadHit('right', h);
            placeUiButton(this.moveRightHitNode, hit.cx, hit.cy, W, h);
            this.bringHitFront(this.moveRightHitNode, playing);
        }
        if (!playing) {
            this.left = false;
            this.right = false;
            this.padPointer = false;
        }
    }

    private ensureCombatHudHitNodes() {
        if (!this.controlHitNode?.isValid) {
            this.controlHitNode = createClickButton(this.node, {
                name: 'ControlHit',
                width: COMBAT_HUD.iconW + 28,
                height: COMBAT_HUD.iconH + 28,
                onClick: () => { this.toggleControlPopup(); },
            }).node;
        }
        if (!this.pauseHitNode?.isValid) {
            this.pauseHitNode = createClickButton(this.node, {
                name: 'PauseHit',
                width: COMBAT_HUD.iconW + 28,
                height: COMBAT_HUD.iconH + 28,
                onClick: () => { this.togglePause(); },
            }).node;
        }
        if (!this.controlOpt0Hit?.isValid) {
            this.controlOpt0Hit = createClickButton(this.node, {
                name: 'CtrlOpt0',
                width: COMBAT_HUD.optionW + 16,
                height: COMBAT_HUD.optionH + 16,
                onClick: () => { this.pickControlMode('buttons'); },
            }).node;
            this.controlOpt0Hit.active = false;
        }
        if (!this.controlOpt1Hit?.isValid) {
            this.controlOpt1Hit = createClickButton(this.node, {
                name: 'CtrlOpt1',
                width: COMBAT_HUD.optionW + 16,
                height: COMBAT_HUD.optionH + 16,
                onClick: () => { this.pickControlMode('gesture'); },
            }).node;
            this.controlOpt1Hit.active = false;
        }
        if (!this.controlCloseHitNode?.isValid) {
            this.controlCloseHitNode = createClickButton(this.node, {
                name: 'CtrlClose',
                width: COMBAT_HUD.closeW + 16,
                height: COMBAT_HUD.closeH + 16,
                onClick: () => { this.closeControlPopup(); },
            }).node;
            this.controlCloseHitNode.active = false;
        }
        for (let i = 0; i < 3; i++) {
            const idx = i as 0 | 1 | 2;
            if (!this.skillHitNodes[idx]?.isValid) {
                this.skillHitNodes[idx] = createClickButton(this.node, {
                    name: `SkillHit${idx}`,
                    width: SKILL_BAR.cardW + 8,
                    height: SKILL_BAR.cardH + 8,
                    onClick: () => { this.triggerSkill(idx); },
                }).node;
                this.skillHitNodes[idx]!.active = false;
            }
        }
        this.layoutCombatHudHitNodes();
    }

    private syncHitSize(node: Node | null, w: number, h: number) {
        if (!node?.isValid) return;
        node.getComponent(UITransform)?.setContentSize(w, h);
    }

    private layoutCombatHudHitNodes() {
        const h = this.playHeight;
        const showUtils = this.bootDone && this.inCombat() && !this.leaderboardOpen;
        if (this.controlHitNode?.isValid) {
            const hit = controlIconHit();
            this.syncHitSize(this.controlHitNode, COMBAT_HUD.iconW + 28, COMBAT_HUD.iconH + 28);
            placeUiButton(this.controlHitNode, hit.cx, hit.cy, W, h);
            this.bringHitFront(this.controlHitNode, showUtils);
        }
        if (this.pauseHitNode?.isValid) {
            const hit = pauseIconHit();
            this.syncHitSize(this.pauseHitNode, COMBAT_HUD.iconW + 28, COMBAT_HUD.iconH + 28);
            placeUiButton(this.pauseHitNode, hit.cx, hit.cy, W, h);
            this.bringHitFront(this.pauseHitNode, showUtils);
        }
        const popup = this.bootDone && this.controlPopupOpen;
        if (this.controlOpt0Hit?.isValid) {
            const hit = controlOptionHit(h, 0);
            this.syncHitSize(this.controlOpt0Hit, COMBAT_HUD.optionW + 16, COMBAT_HUD.optionH + 16);
            placeUiButton(this.controlOpt0Hit, hit.cx, hit.cy, W, h);
            this.bringHitFront(this.controlOpt0Hit, popup);
        }
        if (this.controlOpt1Hit?.isValid) {
            const hit = controlOptionHit(h, 1);
            this.syncHitSize(this.controlOpt1Hit, COMBAT_HUD.optionW + 16, COMBAT_HUD.optionH + 16);
            placeUiButton(this.controlOpt1Hit, hit.cx, hit.cy, W, h);
            this.bringHitFront(this.controlOpt1Hit, popup);
        }
        if (this.controlCloseHitNode?.isValid) {
            const hit = controlCloseHit(h);
            this.syncHitSize(this.controlCloseHitNode, COMBAT_HUD.closeW + 16, COMBAT_HUD.closeH + 16);
            placeUiButton(this.controlCloseHitNode, hit.cx, hit.cy, W, h);
            this.bringHitFront(this.controlCloseHitNode, popup);
        }
        const canSkill = this.bootDone && this.model.phase === 'playing' && !this.leaderboardOpen && !this.isFrozen();
        for (let i = 0; i < 3; i++) {
            const node = this.skillHitNodes[i];
            if (!node?.isValid) continue;
            const hit = skillButtonHit(i as 0 | 1 | 2, h);
            this.syncHitSize(node, SKILL_BAR.cardW + 8, SKILL_BAR.cardH + 8);
            placeUiButton(node, hit.cx, hit.cy, W, h);
            this.bringHitFront(node, canSkill);
        }
    }

    private triggerSkill(index: 0 | 1 | 2) {
        if (!this.bootDone || this.model.phase !== 'playing' || this.isFrozen() || this.leaderboardOpen) return;
        const now = Date.now();
        if (now - this.lastSkillAt < 120) return;
        this.lastSkillAt = now;
        const map: readonly SkillId[] = ['focus', 'shield', 'wave'];
        if (this.model.triggerSkill(map[index])) {
            this.renderDirty = true;
        }
    }

    private combatHudState() {
        return {
            controlMode: this.controlMode,
            controlPopupOpen: this.controlPopupOpen,
            paused: this.paused,
        };
    }

    private togglePause() {
        if (!this.bootDone || !this.inCombat() || this.controlPopupOpen) return;
        this.paused = !this.paused;
        this.left = false;
        this.right = false;
        this.padPointer = false;
        this.layoutMovePadHitNodes();
        this.layoutCombatHudHitNodes();
        this.renderDirty = true;
        this.readyRendered = false;
    }

    private toggleControlPopup() {
        if (!this.bootDone || !this.inCombat()) return;
        if (this.controlPopupOpen) {
            this.closeControlPopup();
            return;
        }
        this.controlPopupOpen = true;
        this.left = false;
        this.right = false;
        this.padPointer = false;
        this.layoutMovePadHitNodes();
        this.layoutCombatHudHitNodes();
        this.renderDirty = true;
        this.readyRendered = false;
    }

    private closeControlPopup() {
        this.controlPopupOpen = false;
        this.layoutMovePadHitNodes();
        this.layoutCombatHudHitNodes();
        this.renderDirty = true;
        this.readyRendered = false;
    }

    private pickControlMode(mode: ControlMode) {
        this.setControlMode(mode);
        this.closeControlPopup();
    }

    private flushLeaderboardFrame() {
        this.renderDirty = true;
        const commands = this.inCombat()
            ? composeZombieGate(
                this.model,
                this.hover,
                { open: this.leaderboardOpen, rows: this.leaderboardRows },
                { left: this.left, right: this.right },
                this.combatHudState(),
                { hideWorld: true },
            )
            : this.composeOutFrame();
        this.render(commands);
        this.renderDirty = false;
        this.layoutLeaderboardHitNodes();
        this.layoutMovePadHitNodes();
        this.layoutCombatHudHitNodes();
        this.syncOutOfMatchHitNodes();
    }

    private composeOutFrame(): DrawCommand[] {
        const cmds = composeOutOfMatchUi(this.outOfMatchState(), this.hover, this.playHeight);
        if (this.leaderboardOpen) {
            const overlay = composeLeaderboardOverlay(this.leaderboardRows, this.hover, this.playHeight);
            for (const c of overlay) cmds.push(c);
        }
        return cmds;
    }

    /** Prefer spriteFrame sub-asset; fall back to ImageAsset → Texture2D → SpriteFrame. */
    private loadFrame(key: ArtKey, basePath: string): Promise<void> {
        return new Promise((resolve, reject) => {
            resources.load(`${basePath}/spriteFrame`, SpriteFrame, (sfErr, frame) => {
                if (!sfErr && frame) {
                    if (this.isValid) {
                        this.applyNearestFilter(frame);
                        this.frames[key] = frame;
                    }
                    resolve();
                    return;
                }
                resources.load(basePath, ImageAsset, (imgErr, image) => {
                    if (imgErr || !image) {
                        reject(sfErr ?? imgErr ?? new Error(basePath));
                        return;
                    }
                    if (!this.isValid) { resolve(); return; }
                    const texture = new Texture2D();
                    texture.image = image;
                    texture.setFilters(Texture2D.Filter.NEAREST, Texture2D.Filter.NEAREST);
                    const created = new SpriteFrame();
                    created.texture = texture;
                    this.frames[key] = created;
                    resolve();
                });
            });
        });
    }

    /** Keep character art blocky (Soul Knight / pixel look). */
    private applyNearestFilter(frame: SpriteFrame) {
        const texture = frame.texture as Texture2D | null;
        if (texture && typeof texture.setFilters === 'function') {
            texture.setFilters(Texture2D.Filter.NEAREST, Texture2D.Filter.NEAREST);
        }
    }

    start() {
        this.syncPlaySize();
        this.ensureCanvasWidget();
        this.ensureLeaderboardHitNodes();
        this.ensureMovePadHitNodes();
        this.ensureCombatHudHitNodes();
        this.renderDirty = true;
    }

    update(dt: number) {
        const visibleH = Math.max(960, Math.round(view.getVisibleSize().height));
        if (visibleH !== this.playHeight) {
            this.syncPlaySize();
            this.ensureCanvasWidget();
            this.renderDirty = true;
            this.readyRendered = false;
        }
        const step = Math.min(dt, 0.05);

        if (!this.bootDone) {
            this.tickBoot(step);
            this.render(composeLoadingScreen(W, this.playHeight, {
                progress: this.loadDisplay,
                bannerReady: Boolean(this.frames.banner),
            }));
            this.renderDirty = false;
            return;
        }

        this.laneCool = Math.max(0, this.laneCool - step);
        if (this.toastTimer > 0) {
            this.toastTimer = Math.max(0, this.toastTimer - step);
            if (this.toastTimer === 0 && this.toastText) {
                this.toastText = '';
                this.renderDirty = true;
                this.readyRendered = false;
            }
        }
        if (!this.isFrozen() && !this.leaderboardOpen && this.model.phase === 'playing' && this.laneCool <= 0) {
            if (this.left !== this.right) {
                this.model.shiftLane(this.right ? 1 : -1);
                this.laneCool = 0.18;
                this.renderDirty = true;
            }
        }
        if (!this.isFrozen()) this.model.tick(dt);
        if (this.model.phase !== this.lastPhase) {
            if (this.model.phase === 'won' || this.model.phase === 'lost') {
                const ctx = this.activeRunContext ?? {
                    stage: this.model.stage,
                    heroId: this.meta.getState().selectedHero,
                    affixes: this.meta.getState().activeAffixes.slice(),
                    blessingId: null,
                };
                this.lastSettlement = this.meta.recordRun({
                    won: this.model.phase === 'won',
                    stage: ctx.stage,
                    heroId: ctx.heroId,
                    score: this.model.score,
                    kills: this.model.kills,
                    peakUnits: this.model.peakUnits,
                    elapsed: this.model.elapsed,
                    affixes: ctx.affixes,
                    blessingId: ctx.blessingId,
                });
                const updated = this.meta.getState();
                this.stagePage = Math.floor((updated.selectedStage - 1) / STAGES_PER_CHAPTER);
                if (this.model.phase === 'won') {
                    void this.leaderboard.saveClearedStages(updated.highestClearedStage);
                }
                this.outPage = 'results';
            }
            if (!this.inCombat()) {
                this.paused = false;
                this.controlPopupOpen = false;
            }
            this.lastPhase = this.model.phase;
            this.renderDirty = true;
            this.readyRendered = false;
            this.layoutLeaderboardHitNodes();
            this.layoutMovePadHitNodes();
            this.layoutCombatHudHitNodes();
            this.syncOutOfMatchHitNodes();
        }
        const combat = this.inCombat();
        if (combat) {
            this.track?.setVisible(true);
            this.track?.sync(this.model, this.frames);
        } else if (this.track?.isReady()) {
            this.showcaseClock += step;
            const inTurntable = (this.outPage === 'heroes' && this.heroTab === 'roster')
                || this.outPage === 'weapons' || this.outPage === 'armory';
            if (inTurntable && !this.previewDragging && !this.previewUserRotated) {
                this.previewYaw = (this.previewYaw + step * 22) % 360;
            }
            const save = this.meta.getState();
            const ov = computeMetaOverview(save);
            this.track.setVisible(true);
            this.track.syncShowcase(this.showcaseClock, {
                page: this.outPage,
                heroTab: this.heroTab,
                heroId: save.selectedHero,
                heroAsset: getHeroDef(save.selectedHero).asset,
                previewHeroId: this.previewHeroId,
                weaponId: save.selectedWeapon,
                previewWeaponId: this.previewWeaponId,
                previewYaw: this.previewYaw,
                previewPitch: this.previewPitch,
                stage: save.selectedStage,
                equippedWeaponTier: save.equippedWeapon,
                initialUnits: ov.initialUnits,
                result: this.model.phase === 'won' ? 'won' : this.model.phase === 'lost' ? 'lost' : null,
                activeAffixesCount: save.activeAffixes.length,
            }, this.frames);
        } else {
            this.track?.setVisible(false);
        }
        // Hold-to-lane needs continuous redraw while a pad is pressed.
        if (this.left || this.right) this.renderDirty = true;
        if (!combat && this.readyRendered && !this.renderDirty && !this.leaderboardOpen) return;

        const commands = combat
            ? composeZombieGate(
                this.model,
                this.hover,
                { open: this.leaderboardOpen, rows: this.leaderboardRows },
                { left: this.left, right: this.right },
                this.combatHudState(),
                { hideWorld: true },
            )
            : this.composeOutFrame();
        this.render(commands);
        this.renderDirty = false;
        if (!combat && !this.leaderboardOpen) this.readyRendered = true;
    }

    /** Ease the chunky bar and release to ready panel after min time. */
    private tickBoot(dt: number) {
        const elapsed = Date.now() - this.loadStartedAt;
        if (this.artReady && elapsed >= LOAD_UI.minMs) this.loadTarget = 1;
        const catchUp = Math.max(0.35 * dt, (this.loadTarget - this.loadDisplay) * Math.min(1, 6 * dt));
        if (this.loadDisplay < this.loadTarget) {
            this.loadDisplay = Math.min(this.loadTarget, this.loadDisplay + catchUp);
            this.renderDirty = true;
        }
        if (this.artReady && this.loadDisplay >= 0.995 && elapsed >= LOAD_UI.minMs) {
            this.loadDisplay = 1;
            this.bootDone = true;
            this.renderDirty = true;
            this.readyRendered = false;
            this.layoutLeaderboardHitNodes();
            this.layoutMovePadHitNodes();
            this.layoutCombatHudHitNodes();
            this.syncOutOfMatchHitNodes();
        }
    }

    private render(commands: DrawCommand[]) {
        // Do NOT merge moving world rects into one Graphics — that forced clear+redraw every frame (~30fps).
        const live = new Set<string>();
        let index = 0;
        for (const c of commands) {
            live.add(c.id);
            let item = this.drawNodes.get(c.id);
            if (!item) {
                item = this.acquireDrawNode(c);
                item.node.name = c.id;
                this.drawNodes.set(c.id, item);
            }
            item.node.active = true;
            if (item.lastSibling !== index) {
                item.lastSibling = index;
                item.node.setSiblingIndex(index);
            }
            index++;

            const cx = W / 2;
            const cy = this.playHeight / 2;
            const x = c.x ?? cx, y = c.y ?? cy;
            const w = c.w ?? 1, h = c.h ?? 1;
            const scrollY = c.scrollY ?? 0;
            // Lines are stroked in absolute space; keep node at origin.
            if (c.kind === 'line') item.node.setPosition(0, 0, 0);
            else item.node.setPosition(x - cx, cy - y - scrollY, 0);

            // Content signature excludes x/y — camera scroll only moves nodes (battle-style).
            const signature = this.contentSignature(c);
            if (signature === item.signature) continue;
            item.signature = signature;
            item.node.getComponent(UITransform)!.setContentSize(Math.max(w, 1), Math.max(h, 1));
            const alpha = c.alpha == null ? 255 : Math.round(Math.max(0, Math.min(1, c.alpha)) * 255);
            if (item.label) {
                const l = item.label;
                l.string = c.text ?? '';
                l.fontSize = c.size ?? 24;
                l.lineHeight = (c.size ?? 24) * 1.3;
                const color = new Color(c.fill ?? '#153d59');
                color.a = alpha;
                l.color = color;
                l.isBold = c.bold ?? true;
                l.horizontalAlign = HorizontalTextAlignment.CENTER;
                l.verticalAlign = VerticalTextAlignment.CENTER;
                l.overflow = Label.Overflow.NONE;
                l.enableWrapText = false;
                l.fontFamily = 'Arial Black, Impact, Microsoft YaHei, sans-serif';
            } else if (item.sprite) {
                item.sprite.sizeMode = Sprite.SizeMode.CUSTOM;
                const frame = this.frames[c.asset as ArtKey] ?? null;
                item.sprite.spriteFrame = frame;
                item.sprite.color = new Color(255, 255, 255, alpha);
                let g = item.node.getComponent(Graphics);
                if (!frame) {
                    if (!g) g = item.node.addComponent(Graphics);
                    g.clear();
                    if (c.asset === 'banner') {
                        g.fillColor = new Color(36, 48, 56, alpha);
                        g.rect(-w * 0.5, -h * 0.5, w, h);
                        g.fill();
                    } else {
                        const body = c.asset === 'squirrel'
                            ? new Color(196, 165, 116, alpha)
                            : new Color(74, 163, 255, alpha);
                        g.fillColor = body;
                        g.ellipse(0, 0, w * 0.42, h * 0.42);
                        g.fill();
                        g.fillColor = new Color(255, 255, 255, alpha);
                        g.ellipse(-w * 0.12, h * 0.08, w * 0.08, h * 0.08);
                        g.ellipse(w * 0.12, h * 0.08, w * 0.08, h * 0.08);
                        g.fill();
                    }
                } else if (g) {
                    g.clear();
                }
            } else if (item.graphics) {
                const g = item.graphics;
                g.clear();
                if (c.kind === 'graphicsBatch') {
                    this.drawGraphicsBatch(g, c.graphicsCommands ?? []);
                } else if (c.kind === 'line') {
                    const stroke = new Color(c.stroke ?? '#ffe566');
                    stroke.a = alpha;
                    g.strokeColor = stroke;
                    g.lineWidth = c.line ?? 3;
                    const cx = W / 2;
                    const cy = this.playHeight / 2;
                    g.moveTo((c.x ?? 0) - cx, cy - (c.y ?? 0));
                    g.lineTo((c.x2 ?? 0) - cx, cy - (c.y2 ?? 0));
                    g.stroke();
                } else {
                    const fill = new Color(c.fill ?? '#ffffff');
                    fill.a = alpha;
                    g.fillColor = fill;
                    g.strokeColor = new Color(c.stroke ?? '#153d59');
                    g.lineWidth = c.line ?? 1;
                    if (c.kind === 'ellipse') g.ellipse(0, 0, w / 2, h / 2);
                    else g.rect(-w / 2, -h / 2, w, h);
                    g.fill();
                    if (c.stroke) g.stroke();
                }
            }
        }
        for (const [id, item] of this.drawNodes) {
            if (live.has(id)) continue;
            this.releaseDrawNode(item);
            this.drawNodes.delete(id);
        }
    }

    private drawGraphicsBatch(g: Graphics, commands: DrawCommand[]) {
        // Group by fill color and issue one fill() per group — critical for the floor batch.
        const cx = W / 2;
        const cy = this.playHeight / 2;
        let i = 0;
        while (i < commands.length) {
            const fill = commands[i].fill ?? '#ffffff';
            g.fillColor = new Color(fill);
            const start = i;
            while (i < commands.length && (commands[i].fill ?? '#ffffff') === fill) {
                const c = commands[i];
                const x = c.x ?? cx, y = c.y ?? cy;
                const w = c.w ?? 1, h = c.h ?? 1;
                const rad = c.radius ?? 0;
                if (c.kind === 'ellipse') g.ellipse(x - cx, cy - y, w / 2, h / 2);
                else if (rad > 0) g.roundRect(x - cx - w / 2, cy - y - h / 2, w, h, Math.min(rad, w / 2, h / 2));
                else g.rect(x - cx - w / 2, cy - y - h / 2, w, h);
                i++;
            }
            g.fill();
            // Optional strokes only for the rare batched items that need them.
            for (let j = start; j < i; j++) {
                const c = commands[j];
                if (!c.stroke) continue;
                const x = c.x ?? cx, y = c.y ?? cy;
                const w = c.w ?? 1, h = c.h ?? 1;
                g.strokeColor = new Color(c.stroke);
                g.lineWidth = c.line ?? 1;
                const rad = c.radius ?? 0;
                if (rad > 0) g.roundRect(x - cx - w / 2, cy - y - h / 2, w, h, Math.min(rad, w / 2, h / 2));
                else g.rect(x - cx - w / 2, cy - y - h / 2, w, h);
                g.stroke();
            }
        }
    }

    private poolKey(c: DrawCommand): string {
        if (c.kind === 'image') return `image:${c.asset ?? ''}`;
        if (c.kind === 'text') return 'text';
        if (c.kind === 'line') return 'line';
        return 'graphics';
    }

    private acquireDrawNode(c: DrawCommand): DrawNode {
        const poolKey = this.poolKey(c);
        const pool = this.nodePools.get(poolKey);
        const pooled = pool?.pop();
        if (pooled) return pooled;
        const node = new Node(c.id);
        node.layer = Layers.Enum.UI_2D;
        node.addComponent(UITransform);
        this.node.addChild(node);
        const item: DrawNode = { node, signature: '', poolKey, lastSibling: -1 };
        if (c.kind === 'text') item.label = node.addComponent(Label);
        else if (c.kind === 'image') item.sprite = node.addComponent(Sprite);
        else item.graphics = node.addComponent(Graphics);
        return item;
    }

    private releaseDrawNode(item: DrawNode) {
        item.node.active = false;
        item.signature = '';
        item.lastSibling = -1;
        let pool = this.nodePools.get(item.poolKey);
        if (!pool) {
            pool = [];
            this.nodePools.set(item.poolKey, pool);
        }
        pool.push(item);
    }

    /** Shape/style only — positions update via setPosition without Graphics.clear. */
    private contentSignature(c: DrawCommand): string {
        if (c.kind === 'graphicsBatch') {
            const batched = c.graphicsCommands ?? [];
            if (c.id === 'floor') return ['floor', c.floorSnap ?? '', batched.length].join('|');
            // Intro shards move every frame — include a sample point so Graphics redraws.
            if (c.id === 'introBurst') {
                const a = batched[0];
                const b = batched[batched.length - 1];
                return ['burst', batched.length, a?.x, a?.y, b?.x, b?.y].join('|');
            }
            return ['gb', c.id, c.fill ?? '', batched.length, batched[0]?.x, batched[0]?.y, batched[0]?.fill, batched[batched.length - 1]?.fill].join('|');
        }
        if (c.kind === 'line') {
            // Lines are absolute strokes; include endpoints so they redraw while flying.
            return ['line', c.x, c.y, c.x2, c.y2, c.stroke, c.line, c.alpha ?? 1].join('|');
        }
        return [
            c.kind, c.w ?? 1, c.h ?? 1, c.radius ?? 0,
            c.fill ?? '', c.stroke ?? '', c.line ?? 1, c.text ?? '', c.size ?? 24,
            c.bold ?? true, c.asset ?? '', c.alpha ?? 1,
            c.kind === 'image' ? Boolean(this.frames[c.asset as ArtKey]) : '',
        ].join('|');
    }

    private move(x: number) {
        if (!this.bootDone || this.leaderboardOpen || this.isFrozen() || this.model.phase !== 'playing' || this.padPointer) return;
        // Gesture mode: drag-to-lane. Buttons mode: pads only (no drag steal).
        if (this.controlMode !== 'gesture') return;
        this.model.setLane(colFromX(x));
        this.renderDirty = true;
    }

    private setHover(x: number, y: number) {
        if (!this.bootDone) return;
        this.hover = { x, y };
        this.renderDirty = true;
    }

    private tap(x: number, y: number) {
        if (!this.bootDone) return;
        if (this.leaderboardOpen) {
            const close = leaderboardCloseHit(this.playHeight);
            if (x >= close.x0 && x <= close.x1 && y >= close.y0 && y <= close.y1) {
                this.closeLeaderboard();
            }
            return;
        }
        if (this.controlPopupOpen) {
            const opt0 = controlOptionHit(this.playHeight, 0);
            const opt1 = controlOptionHit(this.playHeight, 1);
            const close = controlCloseHit(this.playHeight);
            if (x >= opt0.x0 && x <= opt0.x1 && y >= opt0.y0 && y <= opt0.y1) {
                this.pickControlMode('buttons');
                return;
            }
            if (x >= opt1.x0 && x <= opt1.x1 && y >= opt1.y0 && y <= opt1.y1) {
                this.pickControlMode('gesture');
                return;
            }
            if (x >= close.x0 && x <= close.x1 && y >= close.y0 && y <= close.y1) {
                this.closeControlPopup();
            }
            return;
        }
        if (this.inCombat()) {
            const ctrl = controlIconHit();
            if (x >= ctrl.x0 && x <= ctrl.x1 && y >= ctrl.y0 && y <= ctrl.y1) {
                this.toggleControlPopup();
                return;
            }
            const pause = pauseIconHit();
            if (x >= pause.x0 && x <= pause.x1 && y >= pause.y0 && y <= pause.y1) {
                this.togglePause();
                return;
            }
            const lb = leaderboardButtonHit();
            if (x >= lb.x0 && x <= lb.x1 && y >= lb.y0 && y <= lb.y1) {
                void this.toggleLeaderboard();
                return;
            }
            if (this.model.phase === 'playing') {
                for (let i = 0; i < 3; i++) {
                    const sk = skillButtonHit(i as 0 | 1 | 2, this.playHeight);
                    if (x >= sk.x0 && x <= sk.x1 && y >= sk.y0 && y <= sk.y1) {
                        this.triggerSkill(i as 0 | 1 | 2);
                        return;
                    }
                }
            }
            return;
        }
        if (!this.artReady) return;
        const hits = outOfMatchHitTargets(this.outOfMatchState(), this.playHeight);
        for (let i = hits.length - 1; i >= 0; i--) {
            const h = hits[i];
            if (x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1) {
                this.handleOutOfMatchAction(h.id);
                return;
            }
        }
    }

    private async toggleLeaderboard() {
        if (!this.bootDone) return;
        // Node hit + global input can both fire for one click — debounce.
        const now = Date.now();
        if (now - this.lbToggleAt < 250) return;
        this.lbToggleAt = now;

        if (this.leaderboardOpen) {
            this.closeLeaderboard();
            return;
        }
        this.leaderboardOpen = true;
        this.readyRendered = false;
        this.ensureLeaderboardHitNodes();
        this.ensureWechatSubContext();
        if (this.subContextShowTimer) {
            clearTimeout(this.subContextShowTimer);
            this.subContextShowTimer = null;
        }
        const cleared = this.meta.getState().highestClearedStage;
        this.leaderboardRows = buildFallbackClearedBoard(cleared);
        this.flushLeaderboardFrame();
        this.subContextShowTimer = setTimeout(() => {
            if (this.leaderboardOpen && this.subContextNode?.isValid) this.subContextNode.active = true;
            this.subContextShowTimer = null;
        }, 250);
        try {
            this.leaderboardRows = await this.leaderboard.requestFriendBoard(cleared);
        } catch {
            /* preview keeps placeholder rows */
        }
        if (this.leaderboardOpen) this.flushLeaderboardFrame();
    }

    private closeLeaderboard() {
        this.leaderboardOpen = false;
        if (this.subContextShowTimer) {
            clearTimeout(this.subContextShowTimer);
            this.subContextShowTimer = null;
        }
        if (this.subContextNode?.isValid) this.subContextNode.active = false;
        this.flushLeaderboardFrame();
    }

    private ensureWechatSubContext() {
        const wx = (globalThis as unknown as { wx?: unknown }).wx;
        if (!wx || this.subContextNode?.isValid) return;
        const node = new Node('LeaderboardSubContext');
        node.layer = Layers.Enum.UI_2D;
        const ui = node.addComponent(UITransform);
        ui.setContentSize(LB_UI.panelW, LB_UI.panelH);
        this.node.addChild(node);
        try { node.addComponent('cc.SubContextView' as never); } catch (error) {
            console.warn('SubContextView unavailable until WeChat build', error);
        }
        node.active = false;
        this.subContextNode = node;
    }

    private hitAnySkillBar(x: number, y: number): boolean {
        if (this.model.phase !== 'playing' || this.leaderboardOpen || this.isFrozen()) return false;
        for (let i = 0; i < 3; i++) {
            const sk = skillButtonHit(i as 0 | 1 | 2, this.playHeight);
            if (x >= sk.x0 && x <= sk.x1 && y >= sk.y0 && y <= sk.y1) return true;
        }
        return false;
    }

    private inHeroPreviewViewport(x: number, y: number): boolean {
        if (!this.bootDone || this.inCombat() || this.leaderboardOpen) return false;
        if (this.outPage === 'heroes' && this.heroTab === 'roster') {
            const vp = heroShowcaseViewport(this.playHeight);
            return x >= vp.x0 && x <= vp.x1 && y >= vp.y0 && y <= vp.y1;
        }
        if (this.outPage === 'weapons' || this.outPage === 'armory') {
            const vp = weaponShowcaseViewport(this.playHeight);
            return x >= vp.x0 && x <= vp.x1 && y >= vp.y0 && y <= vp.y1;
        }
        return false;
    }

    private beginHeroPreviewDrag(x: number, y: number): boolean {
        if (!this.inHeroPreviewViewport(x, y)) return false;
        this.previewDragging = true;
        this.previewDragMoved = false;
        this.previewDragLast = { x, y };
        return true;
    }

    private dragHeroPreview(x: number, y: number): boolean {
        if (!this.previewDragging) return false;
        const dx = x - this.previewDragLast.x;
        this.previewDragLast = { x, y };
        if (Math.abs(dx) > 0.5) {
            this.previewDragMoved = true;
            this.previewUserRotated = true;
            this.previewYaw = (this.previewYaw - dx * 0.65) % 360;
        }
        return true;
    }

    private onTouchStart(e: EventTouch) {
        this.pointerDown = true;
        const p = this.pointerToCompose(e.getUILocation());
        this.setHover(p.x, p.y);
        if (this.beginHeroPreviewDrag(p.x, p.y)) return;
        // Node hold-hit may already own this touch.
        if (this.padPointer) return;
        // Fallback if UI hit nodes miss (preview / odd cameras).
        const pad = this.model.phase === 'playing'
            && !this.leaderboardOpen
            && !this.isFrozen()
            && this.controlMode === 'buttons'
            ? hitMovePad(p.x, p.y, this.playHeight) : null;
        if (pad) {
            this.padPointer = true;
            this.left = pad === 'left';
            this.right = pad === 'right';
            this.renderDirty = true;
            return;
        }
        if (this.hitAnySkillBar(p.x, p.y)) return;
        this.move(p.x);
    }
    private onTouchMove(e: EventTouch) {
        const p = this.pointerToCompose(e.getUILocation());
        this.setHover(p.x, p.y);
        if (this.dragHeroPreview(p.x, p.y)) return;
        if (!this.pointerDown || this.padPointer) return;
        this.move(p.x);
    }
    private onTouchEnd(e: EventTouch) {
        this.pointerDown = false;
        if (this.previewDragging) {
            const dragged = this.previewDragMoved;
            this.previewDragging = false;
            this.previewDragMoved = false;
            if (dragged) return;
        }
        if (this.padPointer) {
            this.left = false;
            this.right = false;
            this.padPointer = false;
            this.renderDirty = true;
            return;
        }
        const p = this.pointerToCompose(e.getUILocation());
        this.tap(p.x, p.y);
    }
    private onTouchCancel() {
        this.pointerDown = false;
        this.previewDragging = false;
        this.previewDragMoved = false;
        if (this.padPointer) {
            this.left = false;
            this.right = false;
            this.padPointer = false;
            this.renderDirty = true;
        }
    }
    private onMouseDown(e: EventMouse) {
        if (e.getButton() !== 0) return;
        this.pointerDown = true;
        const p = this.pointerToCompose(e.getUILocation());
        this.setHover(p.x, p.y);
        if (this.beginHeroPreviewDrag(p.x, p.y)) return;
        if (this.padPointer) return;
        const pad = this.model.phase === 'playing'
            && !this.leaderboardOpen
            && !this.isFrozen()
            && this.controlMode === 'buttons'
            ? hitMovePad(p.x, p.y, this.playHeight) : null;
        if (pad) {
            this.padPointer = true;
            this.left = pad === 'left';
            this.right = pad === 'right';
            this.renderDirty = true;
        }
    }
    private onMouseMove(e: EventMouse) {
        const p = this.pointerToCompose(e.getUILocation());
        this.setHover(p.x, p.y);
        if (this.dragHeroPreview(p.x, p.y)) return;
        if (this.pointerDown && !this.padPointer) this.move(p.x);
    }
    private onMouseUp(e: EventMouse) {
        if (e.getButton() !== 0) return;
        this.pointerDown = false;
        if (this.previewDragging) {
            const dragged = this.previewDragMoved;
            this.previewDragging = false;
            this.previewDragMoved = false;
            if (dragged) return;
        }
        if (this.padPointer) {
            this.left = false;
            this.right = false;
            this.padPointer = false;
            this.renderDirty = true;
            return;
        }
        const p = this.pointerToCompose(e.getUILocation());
        this.tap(p.x, p.y);
    }
    private onKeyDown(e: EventKeyboard) {
        if (e.keyCode === KeyCode.KEY_P || e.keyCode === KeyCode.ESCAPE) {
            if (this.inCombat()) {
                if (this.controlPopupOpen) { this.closeControlPopup(); return; }
                this.togglePause();
                return;
            }
            if (this.leaderboardOpen) { this.closeLeaderboard(); return; }
            if (this.outPage !== 'lobby' && this.outPage !== 'results') {
                this.outPage = 'lobby';
                this.resetConfirmPending = false;
                this.renderDirty = true;
                this.readyRendered = false;
                this.syncOutOfMatchHitNodes();
            } else if (this.outPage === 'lobby' && this.lobbyInfoOpen) {
                this.lobbyInfoOpen = false;
                this.renderDirty = true;
                this.readyRendered = false;
                this.syncOutOfMatchHitNodes();
            }
            return;
        }
        if (this.isFrozen()) return;
        if (e.keyCode === KeyCode.ARROW_LEFT || e.keyCode === KeyCode.KEY_A) this.left = true;
        if (e.keyCode === KeyCode.ARROW_RIGHT || e.keyCode === KeyCode.KEY_D) this.right = true;
        if (this.model.phase === 'playing' && !this.leaderboardOpen) {
            if (e.keyCode === KeyCode.DIGIT_1 || e.keyCode === KeyCode.KEY_J) { this.triggerSkill(0); return; }
            if (e.keyCode === KeyCode.DIGIT_2 || e.keyCode === KeyCode.KEY_K) { this.triggerSkill(1); return; }
            if (e.keyCode === KeyCode.DIGIT_3 || e.keyCode === KeyCode.KEY_L) { this.triggerSkill(2); return; }
        }
        if (e.keyCode === KeyCode.KEY_T) {
            void this.toggleLeaderboard();
            return;
        }
        if ((e.keyCode === KeyCode.ENTER || e.keyCode === KeyCode.SPACE) && !this.inCombat() && !this.leaderboardOpen) {
            if (this.outPage === 'lobby') this.handleOutOfMatchAction('start-flow');
            else if (this.outPage === 'results') this.handleOutOfMatchAction('result-retry');
        }
    }
    private onKeyUp(e: EventKeyboard) {
        if (e.keyCode === KeyCode.ARROW_LEFT || e.keyCode === KeyCode.KEY_A) this.left = false;
        if (e.keyCode === KeyCode.ARROW_RIGHT || e.keyCode === KeyCode.KEY_D) this.right = false;
    }

    onDisable() {
        this.left = this.right = this.pointerDown = this.padPointer = false;
    }
    onDestroy() {
        if (this.subContextShowTimer) clearTimeout(this.subContextShowTimer);
        view.off('canvas-resize', this.onCanvasResize, this);
        input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
        input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.off(Input.EventType.TOUCH_CANCEL, this.onTouchCancel, this);
        input.off(Input.EventType.MOUSE_DOWN, this.onMouseDown, this);
        input.off(Input.EventType.MOUSE_MOVE, this.onMouseMove, this);
        input.off(Input.EventType.MOUSE_UP, this.onMouseUp, this);
        input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.off(Input.EventType.KEY_UP, this.onKeyUp, this);
    }
}
