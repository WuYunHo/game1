import {
    _decorator, Component, EventKeyboard, EventMouse, EventTouch,
    ImageAsset, input, Input, KeyCode, Layers, Node,
    resources, ResolutionPolicy, SpriteFrame, sys, Texture2D, UITransform,
    view, Widget,
} from 'cc';
import { DrawCommandRenderer } from './platform/DrawCommandRenderer';
import { ZombieGateModel } from './core/ZombieGateModel';
import { evaluateCombatMicroTip, type ActiveMicroTip } from './core/TutorialFlow';
import {
    combatHudFrameSignature, composeLeaderboardOverlay, composeZombieGate, controlCloseHit,
    controlIconHit, controlOptionHit, DrawCommand, getPlayHeight, colFromX, hitMovePad,
    leaderboardButtonHit, leaderboardCloseHit, leaderboardPagerHit, leaderboardTabHit,
    leaderboardViewportRect, movePadHit, pauseIconHit, REVIVE_UI, reviveDeclineHit,
    revivePanelRect, reviveWatchHit, setPlayHeight,
    SKILL_BAR, skillButtonHit, tutorialBlessingCardHit, tutorialSkipHit, W, type ControlMode, type LeaderboardViewState,
} from './ui/combat/ZombieGatePresentation';
import { TUTORIAL_BLESSING_COUNT, TUTORIAL_SKIP_UI } from './ui/combat/TutorialOverlay';
import { LeaderboardRow, LeaderboardService } from './platform/LeaderboardService';
import { AdService, type CustomAdScene, type LaunchEntryContext } from './platform/AdService';
import {
    buildFallbackClearedBoard, buildFallbackDailyBoard, formatDailyDateKey, LB_UI,
    leaderboardPanelRect, paginateLeaderboard, type LeaderboardTab,
} from './ui/combat/LeaderboardUi';
import { composeLoadingScreen, LOAD_UI } from './ui/combat/LoadingUi';
import { MOVE_PAD } from './ui/combat/MovePadUi';
import {
    COMBAT_HUD, CONTROL_MODE_KEY, controlPopupRect, DEFAULT_CONTROL_MODE, DEFAULT_PIXEL_QUALITY,
    PIXEL_QUALITY_KEY, nextPixelQuality, normalizePixelQuality, type PixelQuality,
} from './ui/combat/CombatHudUi';
import { createClickButton, createHoldButton, placeUiButton, type UiButtonHandle } from './platform/UiButton';
import { AudioFeedback } from './platform/AudioFeedback';
import { CombatTrack3D } from './render3d/CombatTrack3D';
import {
    composeOutOfMatchUi, detailShowcaseViewport, heroShowcaseViewport, outOfMatchHitTargets,
    weaponShowcaseViewport, type HeroModelVersion, type OutOfMatchFeedbackEvent, type OutOfMatchState,
} from './ui/out/OutOfMatchUi';
import { OutOfMatchController, type OutOfMatchRewardedSlot } from './ui/out/OutOfMatchController';
import { MetaProgressService } from './meta/MetaProgressService';
import {
    computeMetaOverview, getHeroDef, type BlessingId,
} from './meta/index';
import {
    computeMobileSafeAreaInsets, setSafeAreaInsets,
    type WeChatMenuButtonLike, type WeChatWindowInfoLike,
} from './ui/SafeArea';

const { ccclass } = _decorator;
const HERO_MODEL_VERSION_KEY = 'deepsea_hero_model_version';
type ArtKey = 'fish' | 'chatgpt-dragon' | 'claude-book' | 'gemini-cat' | 'grok-axe'
    | 'weapon-bushaoxin' | 'weapon-shaoxin' | 'weapon-hangbao' | 'weapon-hongwen' | 'weapon-dajieguo'
    | 'squirrel' | 'banner' | 'gate-add' | 'gate-sub' | 'gate-mul' | 'gate-div'
    | 'tunnel-paving' | 'coral-jade' | 'coral-rose';
/** Cocos adapter for the grid early-combat mode (no Boss). */
@ccclass('ZombieGateGame')
export class ZombieGateGame extends Component {
    private model = new ZombieGateModel();
    private renderer: DrawCommandRenderer | null = null;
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
    private lastCombatHudSig = '';
    private lastPhase = this.model.phase;
    private hover: { x: number; y: number } | null = null;
    private leaderboard = new LeaderboardService();
    private leaderboardOpen = false;
    private leaderboardTab: LeaderboardTab = 'stages';
    private leaderboardPage = 0;
    private leaderboardRows: LeaderboardRow[] = [];
    private subContextNode: Node | null = null;
    private subContextShowTimer: ReturnType<typeof setTimeout> | null = null;
    private lbHitNode: Node | null = null;
    private lbMaskHitNode: Node | null = null;
    private lbPanelShieldNode: Node | null = null;
    private lbTabStagesHitNode: Node | null = null;
    private lbTabDailyHitNode: Node | null = null;
    private lbPrevHitNode: Node | null = null;
    private lbNextHitNode: Node | null = null;
    private lbCloseHitNode: Node | null = null;
    private lbToggleAt = 0;
    private moveLeftHitNode: Node | null = null;
    private moveRightHitNode: Node | null = null;
    private controlHitNode: Node | null = null;
    private pauseHitNode: Node | null = null;
    private ctrlMaskHitNode: Node | null = null;
    private ctrlPanelShieldNode: Node | null = null;
    private controlOpt0Hit: Node | null = null;
    private controlOpt1Hit: Node | null = null;
    private controlCloseHitNode: Node | null = null;
    private tutSkipHitNode: Node | null = null;
    private tutBlessingHitNodes: (Node | null)[] = [null, null, null];
    private reviveMaskHitNode: Node | null = null;
    private revivePanelShieldNode: Node | null = null;
    private reviveWatchHitNode: Node | null = null;
    private reviveDeclineHitNode: Node | null = null;
    private skillHitNodes: (Node | null)[] = [null, null, null];
    private activeMicroTip: ActiveMicroTip | null = null;
    private lastSkillAt = 0;
    private lastRevivePromptActive = false;
    /** True while a finger is down on a lane pad (blocks drag-to-lane). */
    private padPointer = false;
    private controlMode: ControlMode = DEFAULT_CONTROL_MODE;
    private pixelQuality: PixelQuality = DEFAULT_PIXEL_QUALITY;
    private heroModelVersion: HeroModelVersion = 'test';
    private controlPopupOpen = false;
    private paused = false;
    private playHeight = 1280;
    private track: CombatTrack3D | null = null;
    private meta = new MetaProgressService();
    private outCtrl = new OutOfMatchController(this.meta, 6);
    private previewDragging = false;
    private previewDragMoved = false;
    private previewDragLast: { x: number; y: number } = { x: 0, y: 0 };
    private outHitPool: UiButtonHandle[] = [];
    private outHitActions: string[] = [];
    private lastActionId = '';
    private lastActionAt = 0;
    private audio = new AudioFeedback();
    private ads = new AdService();

    onLoad() {
        // FIXED_WIDTH: fill left/right; grow height to match device (no letterbox bars).
        view.setDesignResolutionSize(720, 1280, ResolutionPolicy.FIXED_WIDTH);
        this.syncPlaySize();
        this.ensureCanvasWidget();
        this.controlMode = this.readControlMode();
        this.pixelQuality = this.readPixelQuality();
        this.heroModelVersion = this.readHeroModelVersion();
        this.outCtrl.syncFromSave();
        this.ads.initWechatLifecycle((ctx) => this.applyWechatLaunchContext(ctx));
        this.applyWechatLaunchContext(this.ads.getLaunchContext());
        this.track = new CombatTrack3D(this.node.scene, this.node);
        this.track.setPixelQuality(this.pixelQuality);
        this.track.setHeroModelVersion(this.heroModelVersion);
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
        return DEFAULT_CONTROL_MODE;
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

    private readPixelQuality(): PixelQuality {
        try {
            return normalizePixelQuality(sys.localStorage.getItem(PIXEL_QUALITY_KEY));
        } catch { /* preview */ }
        return DEFAULT_PIXEL_QUALITY;
    }

    private setPixelQuality(quality: PixelQuality) {
        this.pixelQuality = normalizePixelQuality(quality);
        try { sys.localStorage.setItem(PIXEL_QUALITY_KEY, this.pixelQuality); } catch { /* preview */ }
        this.track?.setPixelQuality(this.pixelQuality);
        this.renderDirty = true;
        this.readyRendered = false;
    }

    private readHeroModelVersion(): HeroModelVersion {
        try {
            return sys.localStorage.getItem(HERO_MODEL_VERSION_KEY) === 'legacy' ? 'legacy' : 'test';
        } catch { /* preview */ }
        return 'test';
    }

    private setHeroModelVersion(version: HeroModelVersion) {
        this.heroModelVersion = version === 'legacy' ? 'legacy' : 'test';
        try { sys.localStorage.setItem(HERO_MODEL_VERSION_KEY, this.heroModelVersion); } catch { /* preview */ }
        this.track?.setHeroModelVersion(this.heroModelVersion);
        this.renderDirty = true;
        this.readyRendered = false;
    }

    private isFrozen(): boolean {
        return this.paused || this.controlPopupOpen || this.leaderboardOpen || this.model.revivePromptActive;
    }

    private inCombat(): boolean {
        return this.model.phase === 'playing' || this.model.phase === 'intro';
    }

    /** Match presentation + node size to the actual FIXED_WIDTH visible height, and sync mobile safe area. */
    private syncPlaySize() {
        const visible = view.getVisibleSize();
        const h = Math.max(960, Math.round(visible.height));
        setPlayHeight(h);
        this.playHeight = getPlayHeight();
        this.syncSafeArea(visible);
    }

    private syncSafeArea(visible: { width: number; height: number }) {
        let cocosSafeRect: { x: number; y: number; width: number; height: number } | null = null;
        try {
            if (typeof sys.getSafeAreaRect === 'function') {
                // Pass symmetric=false so Cocos does not mirror the top notch/status bar onto the bottom edge in portrait mode.
                const r = sys.getSafeAreaRect(false);
                if (r) cocosSafeRect = { x: r.x, y: r.y, width: r.width, height: r.height };
            }
        } catch { /* preview / unsupported */ }

        let wxWindowInfo: WeChatWindowInfoLike | null = null;
        let wxMenuButton: WeChatMenuButtonLike | null = null;
        const wxObj = (globalThis as unknown as {
            wx?: {
                getWindowInfo?: () => WeChatWindowInfoLike;
                getSystemInfoSync?: () => WeChatWindowInfoLike;
                getMenuButtonBoundingClientRect?: () => WeChatMenuButtonLike;
            };
        }).wx;
        if (wxObj) {
            try {
                wxWindowInfo = typeof wxObj.getWindowInfo === 'function'
                    ? wxObj.getWindowInfo()
                    : typeof wxObj.getSystemInfoSync === 'function'
                        ? wxObj.getSystemInfoSync()
                        : null;
            } catch { /* ignore */ }
            try {
                if (typeof wxObj.getMenuButtonBoundingClientRect === 'function') {
                    wxMenuButton = wxObj.getMenuButtonBoundingClientRect();
                }
            } catch { /* ignore */ }
        }

        let cssInsets: { top: number; bottom: number; left: number; right: number; viewportW: number; viewportH: number } | null = null;
        if (!wxObj && typeof document !== 'undefined' && document.body && typeof getComputedStyle === 'function') {
            try {
                const probe = document.createElement('div');
                probe.style.cssText = 'position:fixed;left:0;top:0;visibility:hidden;pointer-events:none;'
                    + 'padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);'
                    + 'padding-left:env(safe-area-inset-left,0px);padding-right:env(safe-area-inset-right,0px);';
                document.body.appendChild(probe);
                const cs = getComputedStyle(probe);
                const top = parseFloat(cs.paddingTop) || 0;
                const bottom = parseFloat(cs.paddingBottom) || 0;
                const left = parseFloat(cs.paddingLeft) || 0;
                const right = parseFloat(cs.paddingRight) || 0;
                document.body.removeChild(probe);
                if (top > 0 || bottom > 0 || left > 0 || right > 0) {
                    cssInsets = {
                        top,
                        bottom,
                        left,
                        right,
                        viewportW: typeof window !== 'undefined' ? window.innerWidth : 0,
                        viewportH: typeof window !== 'undefined' ? window.innerHeight : 0,
                    };
                }
            } catch { /* ignore */ }
        }

        const insets = computeMobileSafeAreaInsets({
            playW: W,
            playH: this.playHeight,
            visibleSize: visible,
            cocosSafeRect,
            wxWindowInfo,
            wxMenuButton,
            cssInsets,
        });
        setSafeAreaInsets(insets, this.playHeight);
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
                width: LB_UI.buttonW + 28,
                height: LB_UI.buttonH + 28,
                onClick: () => { void this.toggleLeaderboard(); },
            }).node;
        }
        if (!this.lbMaskHitNode?.isValid) {
            this.lbMaskHitNode = createClickButton(this.node, {
                name: 'LbMaskHit',
                width: W,
                height: this.playHeight,
                onClick: () => { if (this.leaderboardOpen) this.closeLeaderboard(); },
            }).node;
            this.lbMaskHitNode.active = false;
        }
        if (!this.lbPanelShieldNode?.isValid) {
            this.lbPanelShieldNode = createClickButton(this.node, {
                name: 'LbPanelShield',
                width: LB_UI.panelW,
                height: LB_UI.panelH,
                onClick: () => { /* absorb taps inside modal panel */ },
            }).node;
            this.lbPanelShieldNode.active = false;
        }
        if (!this.lbTabStagesHitNode?.isValid) {
            this.lbTabStagesHitNode = createClickButton(this.node, {
                name: 'LbTabStagesHit',
                width: LB_UI.tabW + 8,
                height: LB_UI.tabH + 8,
                onClick: () => { if (this.leaderboardOpen) this.setLeaderboardTab('stages'); },
            }).node;
            this.lbTabStagesHitNode.active = false;
        }
        if (!this.lbTabDailyHitNode?.isValid) {
            this.lbTabDailyHitNode = createClickButton(this.node, {
                name: 'LbTabDailyHit',
                width: LB_UI.tabW + 8,
                height: LB_UI.tabH + 8,
                onClick: () => { if (this.leaderboardOpen) this.setLeaderboardTab('daily'); },
            }).node;
            this.lbTabDailyHitNode.active = false;
        }
        if (!this.lbPrevHitNode?.isValid) {
            this.lbPrevHitNode = createClickButton(this.node, {
                name: 'LbPrevHit',
                width: LB_UI.pagerBtnW + 12,
                height: LB_UI.pagerBtnH + 12,
                onClick: () => { if (this.leaderboardOpen) this.stepLeaderboardPage(-1); },
            }).node;
            this.lbPrevHitNode.active = false;
        }
        if (!this.lbNextHitNode?.isValid) {
            this.lbNextHitNode = createClickButton(this.node, {
                name: 'LbNextHit',
                width: LB_UI.pagerBtnW + 12,
                height: LB_UI.pagerBtnH + 12,
                onClick: () => { if (this.leaderboardOpen) this.stepLeaderboardPage(1); },
            }).node;
            this.lbNextHitNode.active = false;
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
        const modalActive = this.bootDone && this.leaderboardOpen;
        if (this.lbHitNode?.isValid) {
            const open = leaderboardButtonHit();
            placeUiButton(this.lbHitNode, open.cx, open.cy, W, h);
            this.bringHitFront(this.lbHitNode, this.bootDone && this.inCombat() && !this.model.tutorialMode && !this.leaderboardOpen);
        }
        if (this.lbMaskHitNode?.isValid) {
            this.syncHitSize(this.lbMaskHitNode, W, h);
            placeUiButton(this.lbMaskHitNode, W * 0.5, h * 0.5, W, h);
            this.bringHitFront(this.lbMaskHitNode, modalActive);
        }
        if (this.lbPanelShieldNode?.isValid) {
            const panel = leaderboardPanelRect(h);
            this.syncHitSize(this.lbPanelShieldNode, panel.w, panel.h);
            placeUiButton(this.lbPanelShieldNode, panel.cx, panel.cy, W, h);
            this.bringHitFront(this.lbPanelShieldNode, modalActive);
        }
        if (this.subContextNode?.isValid) {
            const vp = leaderboardViewportRect(h);
            const ui = this.subContextNode.getComponent(UITransform);
            ui?.setContentSize(vp.w, vp.h);
            placeUiButton(this.subContextNode, vp.cx, vp.cy, W, h);
            if (modalActive && this.subContextNode.active) {
                this.subContextNode.setSiblingIndex(this.node.children.length - 1);
            }
        }
        if (this.lbTabStagesHitNode?.isValid) {
            const box = leaderboardTabHit('stages', h);
            placeUiButton(this.lbTabStagesHitNode, box.cx, box.cy, W, h);
            this.bringHitFront(this.lbTabStagesHitNode, modalActive);
        }
        if (this.lbTabDailyHitNode?.isValid) {
            const box = leaderboardTabHit('daily', h);
            placeUiButton(this.lbTabDailyHitNode, box.cx, box.cy, W, h);
            this.bringHitFront(this.lbTabDailyHitNode, modalActive);
        }
        if (this.lbPrevHitNode?.isValid) {
            const box = leaderboardPagerHit('prev', h);
            placeUiButton(this.lbPrevHitNode, box.cx, box.cy, W, h);
            this.bringHitFront(this.lbPrevHitNode, modalActive);
        }
        if (this.lbNextHitNode?.isValid) {
            const box = leaderboardPagerHit('next', h);
            placeUiButton(this.lbNextHitNode, box.cx, box.cy, W, h);
            this.bringHitFront(this.lbNextHitNode, modalActive);
        }
        if (this.lbCloseHitNode?.isValid) {
            const close = leaderboardCloseHit(h);
            this.syncHitSize(this.lbCloseHitNode, LB_UI.closeW + 16, LB_UI.closeH + 16);
            placeUiButton(this.lbCloseHitNode, close.cx, close.cy, W, h);
            this.bringHitFront(this.lbCloseHitNode, modalActive);
        }
    }

    private applyWechatLaunchContext(ctx: LaunchEntryContext) {
        this.outCtrl.sidebarBonusAvailable = ctx.fromSidebarRevisit;
        if (ctx.challengerScore && ctx.challengerScore > 0) {
            this.outCtrl.dailyChallengerScore = ctx.challengerScore;
            this.outCtrl.showToast(`收到好友每日同图挑战（目标 ${ctx.challengerScore} 分），点击左侧「每日同图挑战」迎战！`);
        }
        this.renderDirty = true;
        this.readyRendered = false;
    }

    private currentAdSlotRemaining() {
        return {
            revive: this.ads.getRemainingForSlot('revive').slotRemaining,
            result_double: this.ads.getRemainingForSlot('result_double').slotRemaining,
            blessing_all: this.ads.getRemainingForSlot('blessing_all').slotRemaining,
            weapon_trial: this.ads.getRemainingForSlot('weapon_trial').slotRemaining,
        };
    }

    private syncCustomAdVisibility() {
        let scene: CustomAdScene = 'hidden';
        const modalOpen = this.leaderboardOpen
            || this.outCtrl.settingsOpen
            || this.outCtrl.devDebugOpen
            || this.outCtrl.stagesOpen
            || this.outCtrl.archiveOpen
            || this.outCtrl.heroDetailOpen
            || this.outCtrl.weaponDetailOpen;
        if (this.bootDone && !this.inCombat() && !modalOpen) {
            if (this.outCtrl.page === 'lobby' && !this.outCtrl.lobbyInfoOpen) {
                scene = 'lobby';
            } else if (this.outCtrl.page === 'results' && !this.outCtrl.tutorialResult) {
                scene = 'results';
            }
        }
        this.ads.syncCustomAd(scene);
    }

    private outOfMatchState(): OutOfMatchState {
        return this.outCtrl.toViewState(this.model, {
            controlMode: this.controlMode,
            pixelQuality: this.pixelQuality,
            heroModelVersion: this.heroModelVersion,
            hasLive3dBackdrop: Boolean(this.track?.isReady()),
            adSlotRemaining: this.currentAdSlotRemaining(),
            rewardedAdsEnabled: this.ads.isRewardedVideoAvailable(),
        });
    }

    private syncOutOfMatchHitNodes() {
        const activeOut = this.bootDone && !this.inCombat() && !this.leaderboardOpen;
        if (!activeOut) {
            for (const handle of this.outHitPool) {
                if (handle.node?.isValid) handle.node.active = false;
            }
            if (this.leaderboardOpen) this.layoutLeaderboardHitNodes();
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

    private startRogueliteRun(blessingId: BlessingId | null, extraBlessingIds?: BlessingId[]) {
        this.paused = false;
        this.controlPopupOpen = false;
        this.leaderboardOpen = false;
        this.activeMicroTip = null;
        this.ads.syncCustomAd('hidden');
        const allowRevive = this.ads.canShowRewarded('revive').ok;
        this.outCtrl.startRun(this.model, blessingId, {
            extraBlessingIds,
            isDailyChallenge: false,
            allowRevive,
        });
        this.ads.trackEvent('run_start', {
            stage: this.model.stage,
            control_mode: this.controlMode,
            daily: 0,
        });
        this.lastPhase = this.model.phase;
        this.lastRevivePromptActive = this.model.revivePromptActive;
        this.readyRendered = false;
        this.renderDirty = true;
        this.layoutLeaderboardHitNodes();
        this.layoutCombatHudHitNodes();
        this.layoutMovePadHitNodes();
        this.syncOutOfMatchHitNodes();
    }

    private startDailyChallengeRun() {
        this.paused = false;
        this.controlPopupOpen = false;
        this.leaderboardOpen = false;
        this.activeMicroTip = null;
        this.ads.syncCustomAd('hidden');
        const started = this.outCtrl.startRun(this.model, null, {
            isDailyChallenge: true,
            allowRevive: false,
        });
        if (!started) {
            this.renderDirty = true;
            this.readyRendered = false;
            return;
        }
        this.ads.trackEvent('daily_seed_enter', { stage: this.model.stage });
        this.ads.trackEvent('run_start', {
            stage: this.model.stage,
            control_mode: this.controlMode,
            daily: 1,
        });
        this.lastPhase = this.model.phase;
        this.lastRevivePromptActive = this.model.revivePromptActive;
        this.readyRendered = false;
        this.renderDirty = true;
        this.layoutLeaderboardHitNodes();
        this.layoutCombatHudHitNodes();
        this.layoutMovePadHitNodes();
        this.syncOutOfMatchHitNodes();
    }

    private async requestOutOfMatchRewardedAd(slot: OutOfMatchRewardedSlot, onRewarded: () => void) {
        if (!this.ads.isRewardedVideoAvailable()) return;
        const res = await this.ads.showRewardedVideo(slot);
        if (!this.isValid) return;
        if (res.rewarded) {
            onRewarded();
            this.audio.playWeaponUnlock();
        } else if (!res.unconfigured) {
            this.outCtrl.showToast(res.reason);
            this.audio.playUiError();
        }
        this.renderDirty = true;
        this.readyRendered = false;
        this.syncOutOfMatchHitNodes();
        this.syncCustomAdVisibility();
    }

    private async handleReviveWatch() {
        if (!this.bootDone || !this.model.revivePromptActive) return;
        const res = await this.ads.showRewardedVideo('revive');
        if (!this.isValid || !this.model.revivePromptActive) return;
        if (res.rewarded) {
            this.model.acceptRevive();
            this.audio.consume(this.model.drainSfxEvents());
        } else {
            this.audio.playUiError();
            if (res.capReached || res.unconfigured) {
                this.model.declineRevive();
            }
        }
        this.lastRevivePromptActive = this.model.revivePromptActive;
        this.renderDirty = true;
        this.layoutMovePadHitNodes();
        this.layoutCombatHudHitNodes();
    }

    private handleReviveDecline() {
        if (!this.bootDone || !this.model.revivePromptActive) return;
        this.model.declineRevive();
        this.audio.consume(this.model.drainSfxEvents());
        this.lastRevivePromptActive = this.model.revivePromptActive;
        this.renderDirty = true;
        this.layoutMovePadHitNodes();
        this.layoutCombatHudHitNodes();
    }

    private startTutorialRun() {
        this.paused = false;
        this.controlPopupOpen = false;
        this.leaderboardOpen = false;
        this.activeMicroTip = null;
        this.outCtrl.startTutorialRun(this.model);
        this.lastPhase = this.model.phase;
        this.readyRendered = false;
        this.renderDirty = true;
        this.layoutLeaderboardHitNodes();
        this.layoutCombatHudHitNodes();
        this.layoutMovePadHitNodes();
        this.syncOutOfMatchHitNodes();
    }

    private skipTutorialRun() {
        if (!this.bootDone || !this.model.tutorialMode) return;
        this.paused = false;
        this.controlPopupOpen = false;
        this.leaderboardOpen = false;
        this.activeMicroTip = null;
        this.left = false;
        this.right = false;
        this.padPointer = false;
        this.outCtrl.skipTutorialRun(this.model);
        this.lastPhase = this.model.phase;
        this.readyRendered = false;
        this.renderDirty = true;
        this.layoutLeaderboardHitNodes();
        this.layoutCombatHudHitNodes();
        this.layoutMovePadHitNodes();
        this.syncOutOfMatchHitNodes();
    }

    private playOutOfMatchFeedback(ev: OutOfMatchFeedbackEvent) {
        switch (ev.type) {
            case 'hero-unlock':
                this.audio.playWeaponUnlock();
                break;
            case 'hero-upgrade':
                this.audio.playHeroUpgrade(ev.newLevel, ev.isMax);
                break;
            case 'hero-awaken':
                this.audio.playAwakenFanfare('hero', ev.awakenLevel);
                break;
            case 'weapon-upgrade':
                this.audio.playWeaponUpgrade(ev.newLevel, ev.isMax);
                break;
            case 'weapon-awaken':
                this.audio.playAwakenFanfare('weapon', ev.awakenLevel);
                break;
            case 'weapon-unlock':
                this.audio.playWeaponUnlock();
                break;
            case 'talent-awaken':
                this.audio.playAwakenFanfare('talent', ev.awakenLevel);
                break;
            case 'error':
                this.audio.playUiError();
                break;
        }
    }

    private handleOutOfMatchAction(id: string) {
        if (!this.bootDone || this.inCombat()) return;
        const now = Date.now();
        if (id === this.lastActionId && now - this.lastActionAt < 120) return;
        this.lastActionId = id;
        this.lastActionAt = now;
        this.audio.unlock();
        let feedbackPlayed = false;

        const handled = this.outCtrl.handleAction(id, {
            onToggleLeaderboard: () => { void this.toggleLeaderboard(); },
            onStartRun: (blessingId, extraBlessingIds) => { this.startRogueliteRun(blessingId, extraBlessingIds); },
            onStartDailyChallenge: () => { this.startDailyChallengeRun(); },
            onStartTutorial: () => { this.startTutorialRun(); },
            onRequestRewardedAd: (slot, onRewarded) => { void this.requestOutOfMatchRewardedAd(slot, onRewarded); },
            onShareBattleReport: (info) => { this.ads.shareBattleReport(info); },
            onSidebarBonusClaimed: () => { this.ads.trackEvent('sidebar_launch_claim', { rice: 120 }); },
            onResetAccount: () => {
                this.ads.resetCounters();
                try {
                    sys.localStorage.removeItem(LeaderboardService.clearedKey);
                    sys.localStorage.removeItem(LeaderboardService.dailyScoreKey);
                } catch { /* preview */ }
            },
            onToggleControlMode: () => {
                const next = this.controlMode === 'buttons' ? 'gesture' : 'buttons';
                this.setControlMode(next);
                return next;
            },
            onCyclePixelQuality: () => {
                const next = nextPixelQuality(this.pixelQuality);
                this.setPixelQuality(next);
                return next;
            },
            onToggleHeroModelVersion: () => {
                const next: HeroModelVersion = this.heroModelVersion === 'legacy' ? 'test' : 'legacy';
                this.setHeroModelVersion(next);
                return next;
            },
            onFeedback: (ev) => {
                feedbackPlayed = true;
                this.playOutOfMatchFeedback(ev);
            },
        });
        if (!feedbackPlayed) this.audio.playUiClick();
        if (handled) return;

        this.renderDirty = true;
        this.readyRendered = false;
        this.syncOutOfMatchHitNodes();
        this.syncCustomAdVisibility();
    }

    private pressLaneDir(dir: -1 | 1) {
        if (dir < 0) this.left = true;
        else this.right = true;
        if (!this.isFrozen() && !this.leaderboardOpen && this.model.phase === 'playing') {
            this.model.shiftLane(dir);
            this.laneCool = 0.20;
        }
        this.renderDirty = true;
    }

    private ensureMovePadHitNodes() {
        if (!this.moveLeftHitNode?.isValid) {
            this.moveLeftHitNode = createHoldButton(this.node, {
                name: 'MoveLeftHit',
                width: MOVE_PAD.buttonW + 28,
                height: MOVE_PAD.buttonH + 28,
                onDown: () => { this.padPointer = true; this.pressLaneDir(-1); },
                onUp: () => { this.left = false; this.padPointer = false; this.renderDirty = true; },
            }).node;
        }
        if (!this.moveRightHitNode?.isValid) {
            this.moveRightHitNode = createHoldButton(this.node, {
                name: 'MoveRightHit',
                width: MOVE_PAD.buttonW + 28,
                height: MOVE_PAD.buttonH + 28,
                onDown: () => { this.padPointer = true; this.pressLaneDir(1); },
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
            && !(this.model.tutorialMode && this.model.tutorialStep === 'pick_blessing')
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
        if (!this.ctrlMaskHitNode?.isValid) {
            this.ctrlMaskHitNode = createClickButton(this.node, {
                name: 'CtrlMaskHit',
                width: W,
                height: this.playHeight,
                onClick: () => { if (this.controlPopupOpen) this.closeControlPopup(); },
            }).node;
            this.ctrlMaskHitNode.active = false;
        }
        if (!this.ctrlPanelShieldNode?.isValid) {
            this.ctrlPanelShieldNode = createClickButton(this.node, {
                name: 'CtrlPanelShield',
                width: COMBAT_HUD.popupW,
                height: COMBAT_HUD.popupH,
                onClick: () => { /* absorb taps inside modal panel */ },
            }).node;
            this.ctrlPanelShieldNode.active = false;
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
        if (!this.tutSkipHitNode?.isValid) {
            this.tutSkipHitNode = createClickButton(this.node, {
                name: 'TutSkipHit',
                width: TUTORIAL_SKIP_UI.w + 16,
                height: TUTORIAL_SKIP_UI.h + 16,
                onClick: () => { this.skipTutorialRun(); },
            }).node;
            this.tutSkipHitNode.active = false;
        }
        for (let i = 0; i < TUTORIAL_BLESSING_COUNT; i++) {
            const idx = i as 0 | 1 | 2;
            if (!this.tutBlessingHitNodes[idx]?.isValid) {
                this.tutBlessingHitNodes[idx] = createClickButton(this.node, {
                    name: `TutBlessHit${idx}`,
                    width: 540,
                    height: 136,
                    onClick: () => { this.pickTutorialBlessing(idx); },
                }).node;
                this.tutBlessingHitNodes[idx]!.active = false;
            }
        }
        if (!this.reviveMaskHitNode?.isValid) {
            this.reviveMaskHitNode = createClickButton(this.node, {
                name: 'ReviveMaskHit',
                width: W,
                height: this.playHeight,
                onClick: () => { /* modal requires explicit choice */ },
            }).node;
            this.reviveMaskHitNode.active = false;
        }
        if (!this.revivePanelShieldNode?.isValid) {
            this.revivePanelShieldNode = createClickButton(this.node, {
                name: 'RevivePanelShield',
                width: REVIVE_UI.panelW,
                height: REVIVE_UI.panelH,
                onClick: () => { /* absorb taps inside panel */ },
            }).node;
            this.revivePanelShieldNode.active = false;
        }
        if (!this.reviveWatchHitNode?.isValid) {
            this.reviveWatchHitNode = createClickButton(this.node, {
                name: 'ReviveWatchHit',
                width: REVIVE_UI.watchW + 12,
                height: REVIVE_UI.watchH + 12,
                onClick: () => { void this.handleReviveWatch(); },
            }).node;
            this.reviveWatchHitNode.active = false;
        }
        if (!this.reviveDeclineHitNode?.isValid) {
            this.reviveDeclineHitNode = createClickButton(this.node, {
                name: 'ReviveDeclineHit',
                width: REVIVE_UI.declineW + 12,
                height: REVIVE_UI.declineH + 12,
                onClick: () => { this.handleReviveDecline(); },
            }).node;
            this.reviveDeclineHitNode.active = false;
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
        const showUtils = this.bootDone && this.inCombat() && !this.leaderboardOpen && !this.model.revivePromptActive;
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
        if (this.ctrlMaskHitNode?.isValid) {
            this.syncHitSize(this.ctrlMaskHitNode, W, h);
            placeUiButton(this.ctrlMaskHitNode, W * 0.5, h * 0.5, W, h);
            this.bringHitFront(this.ctrlMaskHitNode, popup);
        }
        if (this.ctrlPanelShieldNode?.isValid) {
            const panel = controlPopupRect(h);
            this.syncHitSize(this.ctrlPanelShieldNode, panel.w, panel.h);
            placeUiButton(this.ctrlPanelShieldNode, panel.cx, panel.cy, W, h);
            this.bringHitFront(this.ctrlPanelShieldNode, popup);
        }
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
        const showTutSkip = this.bootDone && this.model.phase === 'playing' && this.model.tutorialMode && !this.isFrozen() && !this.leaderboardOpen;
        if (this.tutSkipHitNode?.isValid) {
            const skip = tutorialSkipHit();
            this.syncHitSize(this.tutSkipHitNode, TUTORIAL_SKIP_UI.w + 16, TUTORIAL_SKIP_UI.h + 16);
            placeUiButton(this.tutSkipHitNode, skip.cx, skip.cy, W, h);
            this.bringHitFront(this.tutSkipHitNode, showTutSkip);
        }
        const showTutBless = showTutSkip && this.model.tutorialStep === 'pick_blessing';
        for (let i = 0; i < TUTORIAL_BLESSING_COUNT; i++) {
            const node = this.tutBlessingHitNodes[i];
            if (!node?.isValid) continue;
            if (showTutBless) {
                const hit = tutorialBlessingCardHit(i as 0 | 1 | 2, h);
                this.syncHitSize(node, hit.w + 8, hit.h + 8);
                placeUiButton(node, hit.cx, hit.cy, W, h);
            }
            this.bringHitFront(node, showTutBless);
        }
        const showRevive = this.bootDone && this.model.phase === 'playing' && this.model.revivePromptActive && !this.leaderboardOpen;
        const canSkill = this.bootDone && this.model.phase === 'playing' && !this.leaderboardOpen && !this.isFrozen() && !showTutBless && !showRevive;
        const skillCount = this.model.skillCount;
        for (let i = 0; i < 3; i++) {
            const node = this.skillHitNodes[i];
            if (!node?.isValid) continue;
            const visible = canSkill && i < skillCount;
            if (visible) {
                const hit = skillButtonHit(i as 0 | 1 | 2, h, undefined, skillCount);
                this.syncHitSize(node, SKILL_BAR.cardW + 8, SKILL_BAR.cardH + 8);
                placeUiButton(node, hit.cx, hit.cy, W, h);
            }
            this.bringHitFront(node, visible);
        }
        if (this.reviveMaskHitNode?.isValid) {
            this.syncHitSize(this.reviveMaskHitNode, W, h);
            placeUiButton(this.reviveMaskHitNode, W * 0.5, h * 0.5, W, h);
            this.bringHitFront(this.reviveMaskHitNode, showRevive);
        }
        if (this.revivePanelShieldNode?.isValid) {
            const panel = revivePanelRect(h);
            this.syncHitSize(this.revivePanelShieldNode, panel.w, panel.h);
            placeUiButton(this.revivePanelShieldNode, panel.cx, panel.cy, W, h);
            this.bringHitFront(this.revivePanelShieldNode, showRevive);
        }
        if (this.reviveWatchHitNode?.isValid) {
            const hit = reviveWatchHit(h);
            this.syncHitSize(this.reviveWatchHitNode, hit.w + 12, hit.h + 12);
            placeUiButton(this.reviveWatchHitNode, hit.cx, hit.cy, W, h);
            this.bringHitFront(this.reviveWatchHitNode, showRevive);
        }
        if (this.reviveDeclineHitNode?.isValid) {
            const hit = reviveDeclineHit(h);
            this.syncHitSize(this.reviveDeclineHitNode, hit.w + 12, hit.h + 12);
            placeUiButton(this.reviveDeclineHitNode, hit.cx, hit.cy, W, h);
            this.bringHitFront(this.reviveDeclineHitNode, showRevive);
        }
    }

    private pickTutorialBlessing(index: 0 | 1 | 2) {
        if (!this.bootDone || !this.model.tutorialMode || this.model.phase !== 'playing' || this.isFrozen() || this.leaderboardOpen) return;
        if (this.model.pickTutorialBlessing(index)) {
            this.audio.playUiClick();
            this.renderDirty = true;
            this.layoutCombatHudHitNodes();
            this.layoutMovePadHitNodes();
        }
    }

    private triggerSkill(index: 0 | 1 | 2) {
        if (!this.bootDone || this.model.phase !== 'playing' || this.isFrozen() || this.leaderboardOpen) return;
        const now = Date.now();
        if (now - this.lastSkillAt < 120) return;
        this.lastSkillAt = now;
        if (this.model.triggerSkillSlot(index)) {
            this.renderDirty = true;
        }
    }

    private combatHudState() {
        return {
            controlMode: this.controlMode,
            controlPopupOpen: this.controlPopupOpen,
            paused: this.paused,
            microTip: this.activeMicroTip,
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

    private leaderboardViewState(): LeaderboardViewState {
        return {
            open: this.leaderboardOpen,
            rows: this.leaderboardRows,
            tab: this.leaderboardTab,
            page: this.leaderboardPage,
            dateKey: formatDailyDateKey(),
            useSubContext: this.leaderboard.isWechatEnv(),
        };
    }

    private flushLeaderboardFrame() {
        this.renderDirty = true;
        const commands = this.inCombat()
            ? composeZombieGate(
                this.model,
                this.hover,
                this.leaderboardViewState(),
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
            const overlay = composeLeaderboardOverlay(this.leaderboardRows, this.hover, this.playHeight, {
                tab: this.leaderboardTab,
                page: this.leaderboardPage,
                dateKey: formatDailyDateKey(),
                useSubContext: this.leaderboard.isWechatEnv(),
            });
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
        if (this.outCtrl.tick(step, this.inCombat(), this.previewDragging)) {
            this.renderDirty = true;
            this.readyRendered = false;
        }
        if (!this.isFrozen() && !this.leaderboardOpen && this.model.phase === 'playing' && this.laneCool <= 0) {
            if (this.left !== this.right) {
                this.model.shiftLane(this.right ? 1 : -1);
                this.laneCool = 0.18;
                this.renderDirty = true;
            }
        }
        if (!this.isFrozen()) {
            this.model.tick(dt);
            this.audio.consume(this.model.drainSfxEvents());
            if (this.activeMicroTip) {
                this.activeMicroTip.timer = Math.max(0, this.activeMicroTip.timer - step);
                if (this.activeMicroTip.timer <= 0) {
                    this.activeMicroTip = null;
                    this.renderDirty = true;
                }
            }
            if (!this.activeMicroTip && !this.model.tutorialMode && this.model.phase === 'playing') {
                const cand = evaluateCombatMicroTip(
                    this.model,
                    this.meta.getState().tutorial.seenTips,
                    this.controlMode,
                );
                if (cand) {
                    this.activeMicroTip = {
                        id: cand.id,
                        text: cand.text,
                        accent: cand.accent,
                        timer: cand.duration,
                        maxTimer: cand.duration,
                    };
                    this.meta.markTutorialTipSeen(cand.id);
                    this.renderDirty = true;
                }
            }
        }
        if (this.model.revivePromptActive !== this.lastRevivePromptActive) {
            this.lastRevivePromptActive = this.model.revivePromptActive;
            this.renderDirty = true;
            this.layoutMovePadHitNodes();
            this.layoutCombatHudHitNodes();
        }
        if (this.model.phase !== this.lastPhase) {
            if (this.model.phase === 'won' || this.model.phase === 'lost') {
                this.activeMicroTip = null;
                const { highestClearedStage, isTutorial, isDailyChallenge } = this.outCtrl.recordRunResult(this.model);
                if (!isTutorial) {
                    this.ads.trackEvent('run_end', {
                        won: this.model.phase === 'won' ? 1 : 0,
                        stage: this.model.stage,
                        elapsed_sec: Math.round(this.model.elapsed),
                        daily: isDailyChallenge ? 1 : 0,
                    });
                    if (isDailyChallenge && this.model.phase === 'won') {
                        this.ads.trackEvent('daily_seed_clear', { score: Math.floor(this.model.score) });
                    }
                    void this.leaderboard.saveRunProgress({
                        clearedStages: (!isDailyChallenge && this.model.phase === 'won') ? highestClearedStage : undefined,
                        dailyScore: Math.floor(this.model.score),
                    });
                }
            }
            if (!this.inCombat()) {
                this.paused = false;
                this.controlPopupOpen = false;
            }
            this.lastPhase = this.model.phase;
            this.lastRevivePromptActive = this.model.revivePromptActive;
            this.renderDirty = true;
            this.readyRendered = false;
            this.layoutLeaderboardHitNodes();
            this.layoutMovePadHitNodes();
            this.layoutCombatHudHitNodes();
            this.syncOutOfMatchHitNodes();
            this.syncCustomAdVisibility();
        }
        const combat = this.inCombat();
        if (combat) {
            this.track?.setVisible(true);
            this.track?.sync(this.model, this.frames);
        } else if (this.track?.isReady()) {
            const save = this.meta.getState();
            const ov = computeMetaOverview(save);
            this.track.setVisible(true);
            this.track.syncShowcase(this.outCtrl.showcaseClock, {
                page: this.outCtrl.page,
                heroTab: this.outCtrl.heroTab,
                heroId: save.selectedHero,
                heroAsset: getHeroDef(save.selectedHero).asset,
                previewHeroId: this.outCtrl.previewHeroId,
                weaponId: save.selectedWeapon,
                previewWeaponId: this.outCtrl.previewWeaponId,
                previewYaw: this.outCtrl.previewYaw,
                previewPitch: this.outCtrl.previewPitch,
                stage: save.selectedStage,
                equippedWeaponTier: save.equippedWeapon,
                initialUnits: ov.initialUnits,
                result: this.model.phase === 'won' ? 'won' : this.model.phase === 'lost' ? 'lost' : null,
                activeAffixesCount: save.activeAffixes.length,
                upgradeFx: this.outCtrl.upgradeFx,
            }, this.frames);
        } else {
            this.track?.setVisible(false);
        }
        if (!combat && this.readyRendered && !this.renderDirty && !this.leaderboardOpen) return;

        const hudState = this.combatHudState();
        const movePadState = { left: this.left, right: this.right };
        if (
            combat
            && this.model.phase === 'playing'
            && !this.leaderboardOpen
            && !this.controlPopupOpen
            && !this.paused
            && !this.model.revivePromptActive
            && this.model.impact <= 0
            && !this.model.squadDeltaFx
            && !this.model.weaponFx
            && !this.model.feverActive
            && this.model.focusTimer <= 0
            && this.model.shieldTimer <= 0
            && this.model.breathTimer <= 0
            && this.model.slowFieldTimer <= 0
            && this.model.cleaveFxTimer <= 0
            && this.model.beamFxTimer <= 0
            && this.model.novaFxTimer <= 0
            && !this.model.tutorialMode
            && !this.activeMicroTip
            && !(this.model.stage === 1 && this.model.elapsed <= 2.9)
            && !this.renderDirty
        ) {
            const sig = combatHudFrameSignature(this.model, movePadState, hudState, this.playHeight);
            if (sig === this.lastCombatHudSig) return;
            this.lastCombatHudSig = sig;
        } else {
            this.lastCombatHudSig = '';
        }

        const commands = combat
            ? composeZombieGate(
                this.model,
                this.hover,
                this.leaderboardViewState(),
                movePadState,
                hudState,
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
            if (this.outCtrl.shouldAutoStartTutorial()) {
                this.startTutorialRun();
                return;
            }
            this.renderDirty = true;
            this.readyRendered = false;
            this.layoutLeaderboardHitNodes();
            this.layoutMovePadHitNodes();
            this.layoutCombatHudHitNodes();
            this.syncOutOfMatchHitNodes();
            this.syncCustomAdVisibility();
        }
    }

    private render(commands: DrawCommand[]) {
        if (!this.renderer) this.renderer = new DrawCommandRenderer(this.node);
        this.renderer.render(commands, this.playHeight, this.frames);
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
            const h = this.playHeight;
            const tabStages = leaderboardTabHit('stages', h);
            if (x >= tabStages.x0 && x <= tabStages.x1 && y >= tabStages.y0 && y <= tabStages.y1) {
                this.setLeaderboardTab('stages');
                return;
            }
            const tabDaily = leaderboardTabHit('daily', h);
            if (x >= tabDaily.x0 && x <= tabDaily.x1 && y >= tabDaily.y0 && y <= tabDaily.y1) {
                this.setLeaderboardTab('daily');
                return;
            }
            const prev = leaderboardPagerHit('prev', h);
            if (x >= prev.x0 && x <= prev.x1 && y >= prev.y0 && y <= prev.y1) {
                this.stepLeaderboardPage(-1);
                return;
            }
            const next = leaderboardPagerHit('next', h);
            if (x >= next.x0 && x <= next.x1 && y >= next.y0 && y <= next.y1) {
                this.stepLeaderboardPage(1);
                return;
            }
            const close = leaderboardCloseHit(h);
            if (x >= close.x0 && x <= close.x1 && y >= close.y0 && y <= close.y1) {
                this.closeLeaderboard();
                return;
            }
            const panel = leaderboardPanelRect(h);
            if (x < panel.x0 || x > panel.x1 || y < panel.y0 || y > panel.y1) {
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
                return;
            }
            const panel = controlPopupRect(this.playHeight);
            if (x < panel.x0 || x > panel.x1 || y < panel.y0 || y > panel.y1) {
                this.closeControlPopup();
            }
            return;
        }
        if (this.inCombat()) {
            if (this.model.revivePromptActive && this.model.phase === 'playing') {
                const watch = reviveWatchHit(this.playHeight);
                if (x >= watch.x0 && x <= watch.x1 && y >= watch.y0 && y <= watch.y1) {
                    void this.handleReviveWatch();
                    return;
                }
                const decline = reviveDeclineHit(this.playHeight);
                if (x >= decline.x0 && x <= decline.x1 && y >= decline.y0 && y <= decline.y1) {
                    this.handleReviveDecline();
                    return;
                }
                return;
            }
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
            if (this.model.tutorialMode && this.model.phase === 'playing') {
                const skip = tutorialSkipHit();
                if (x >= skip.x0 && x <= skip.x1 && y >= skip.y0 && y <= skip.y1) {
                    this.skipTutorialRun();
                    return;
                }
                if (this.model.tutorialStep === 'pick_blessing') {
                    for (let i = 0; i < TUTORIAL_BLESSING_COUNT; i++) {
                        const card = tutorialBlessingCardHit(i as 0 | 1 | 2, this.playHeight);
                        if (x >= card.x0 && x <= card.x1 && y >= card.y0 && y <= card.y1) {
                            this.pickTutorialBlessing(i as 0 | 1 | 2);
                            return;
                        }
                    }
                    return;
                }
            } else if (!this.model.tutorialMode) {
                const lb = leaderboardButtonHit();
                if (x >= lb.x0 && x <= lb.x1 && y >= lb.y0 && y <= lb.y1) {
                    void this.toggleLeaderboard();
                    return;
                }
            }
            if (this.model.phase === 'playing') {
                const count = this.model.skillCount;
                for (let i = 0; i < count; i++) {
                    const sk = skillButtonHit(i as 0 | 1 | 2, this.playHeight, undefined, count);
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

    private setLeaderboardTab(tab: LeaderboardTab) {
        if (this.leaderboardTab === tab && this.leaderboardPage === 0) return;
        this.leaderboardTab = tab;
        this.leaderboardPage = 0;
        void this.refreshLeaderboardData();
    }

    private stepLeaderboardPage(delta: number) {
        const useSubContext = this.leaderboard.isWechatEnv();
        const maxPage = useSubContext
            ? 3
            : Math.max(0, paginateLeaderboard(this.leaderboardRows, this.leaderboardTab, this.leaderboardPage).totalPages - 1);
        const next = Math.max(0, Math.min(maxPage, this.leaderboardPage + delta));
        if (next === this.leaderboardPage) return;
        this.leaderboardPage = next;
        void this.refreshLeaderboardData();
    }

    private async refreshLeaderboardData() {
        const dateKey = formatDailyDateKey();
        const cleared = this.meta.getState().highestClearedStage;
        const dailyScore = this.leaderboard.readLocalDailyBest(dateKey);
        this.leaderboardRows = this.leaderboardTab === 'daily'
            ? buildFallbackDailyBoard(dailyScore)
            : buildFallbackClearedBoard(cleared);
        this.flushLeaderboardFrame();
        try {
            this.leaderboardRows = await this.leaderboard.requestFriendBoard({
                tab: this.leaderboardTab,
                page: this.leaderboardPage,
                pageSize: LB_UI.maxRows,
                currentCleared: cleared,
                currentDailyScore: dailyScore,
                dateKey,
            });
        } catch {
            /* preview keeps fallback rows */
        }
        if (this.leaderboardOpen) this.flushLeaderboardFrame();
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
        this.ads.syncCustomAd('hidden');
        this.leaderboardPage = 0;
        this.readyRendered = false;
        this.ensureLeaderboardHitNodes();
        this.ensureWechatSubContext();
        if (this.subContextShowTimer) {
            clearTimeout(this.subContextShowTimer);
            this.subContextShowTimer = null;
        }
        this.subContextShowTimer = setTimeout(() => {
            if (this.leaderboardOpen && this.subContextNode?.isValid) {
                this.subContextNode.active = true;
                this.layoutLeaderboardHitNodes();
            }
            this.subContextShowTimer = null;
        }, 160);
        await this.refreshLeaderboardData();
    }

    private closeLeaderboard() {
        this.leaderboardOpen = false;
        if (this.subContextShowTimer) {
            clearTimeout(this.subContextShowTimer);
            this.subContextShowTimer = null;
        }
        if (this.subContextNode?.isValid) this.subContextNode.active = false;
        this.flushLeaderboardFrame();
        this.syncCustomAdVisibility();
    }

    private ensureWechatSubContext() {
        const wx = (globalThis as unknown as { wx?: unknown }).wx;
        if (!wx || this.subContextNode?.isValid) return;
        const node = new Node('LeaderboardSubContext');
        node.layer = Layers.Enum.UI_2D;
        const vp = leaderboardViewportRect(this.playHeight);
        const ui = node.addComponent(UITransform);
        ui.setContentSize(vp.w, vp.h);
        placeUiButton(node, vp.cx, vp.cy, W, this.playHeight);
        this.node.addChild(node);
        try { node.addComponent('cc.SubContextView' as never); } catch (error) {
            console.warn('SubContextView unavailable until WeChat build', error);
        }
        node.active = false;
        this.subContextNode = node;
    }

    private hitAnySkillBar(x: number, y: number): boolean {
        if (this.model.phase !== 'playing' || this.leaderboardOpen || this.isFrozen()) return false;
        const count = this.model.skillCount;
        for (let i = 0; i < count; i++) {
            const sk = skillButtonHit(i as 0 | 1 | 2, this.playHeight, undefined, count);
            if (x >= sk.x0 && x <= sk.x1 && y >= sk.y0 && y <= sk.y1) return true;
        }
        return false;
    }

    private hitCombatChrome(x: number, y: number): boolean {
        if (this.hitAnySkillBar(x, y)) return true;
        const ctrl = controlIconHit();
        if (x >= ctrl.x0 && x <= ctrl.x1 && y >= ctrl.y0 && y <= ctrl.y1) return true;
        const pause = pauseIconHit();
        if (x >= pause.x0 && x <= pause.x1 && y >= pause.y0 && y <= pause.y1) return true;
        if (this.model.tutorialMode) {
            const skip = tutorialSkipHit();
            if (x >= skip.x0 && x <= skip.x1 && y >= skip.y0 && y <= skip.y1) return true;
            if (this.model.tutorialStep === 'pick_blessing') return true;
        } else {
            const lb = leaderboardButtonHit();
            if (x >= lb.x0 && x <= lb.x1 && y >= lb.y0 && y <= lb.y1) return true;
        }
        return false;
    }

    private inHeroPreviewViewport(x: number, y: number): boolean {
        if (!this.bootDone || this.inCombat() || this.leaderboardOpen || this.outCtrl.settingsOpen || this.outCtrl.devDebugOpen || this.outCtrl.stagesOpen || this.outCtrl.archiveOpen) return false;
        if (this.outCtrl.heroDetailOpen || this.outCtrl.weaponDetailOpen || this.outCtrl.page === 'hero-detail' || this.outCtrl.page === 'weapon-detail') {
            const vp = detailShowcaseViewport(this.playHeight);
            return x >= vp.x0 && x <= vp.x1 && y >= vp.y0 && y <= vp.y1;
        }
        if (this.outCtrl.page === 'heroes' && this.outCtrl.heroTab === 'roster') {
            const vp = heroShowcaseViewport(this.playHeight);
            return x >= vp.x0 && x <= vp.x1 && y >= vp.y0 && y <= vp.y1;
        }
        if (this.outCtrl.page === 'weapons' || this.outCtrl.page === 'armory') {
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
        if (this.outCtrl.dragPreviewYaw(dx, 0.65)) {
            this.previewDragMoved = true;
        }
        return true;
    }

    private onTouchStart(e: EventTouch) {
        this.audio.unlock();
        this.pointerDown = true;
        if (this.hover) {
            this.hover = null;
            this.renderDirty = true;
        }
        const p = this.pointerToCompose(e.getUILocation());
        if (this.beginHeroPreviewDrag(p.x, p.y)) return;
        // Node hold-hit may already own this touch.
        if (this.padPointer) return;
        // Fallback if UI hit nodes miss (preview / odd cameras).
        const pad = this.model.phase === 'playing'
            && !this.leaderboardOpen
            && !this.isFrozen()
            && !(this.model.tutorialMode && this.model.tutorialStep === 'pick_blessing')
            && this.controlMode === 'buttons'
            ? hitMovePad(p.x, p.y, this.playHeight) : null;
        if (pad) {
            this.padPointer = true;
            this.left = false;
            this.right = false;
            this.pressLaneDir(pad === 'left' ? -1 : 1);
            return;
        }
        if (this.hitCombatChrome(p.x, p.y)) return;
        this.move(p.x);
    }
    private onTouchMove(e: EventTouch) {
        const p = this.pointerToCompose(e.getUILocation());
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
        this.audio.unlock();
        this.pointerDown = true;
        const p = this.pointerToCompose(e.getUILocation());
        this.setHover(p.x, p.y);
        if (this.beginHeroPreviewDrag(p.x, p.y)) return;
        if (this.padPointer) return;
        const pad = this.model.phase === 'playing'
            && !this.leaderboardOpen
            && !this.isFrozen()
            && !(this.model.tutorialMode && this.model.tutorialStep === 'pick_blessing')
            && this.controlMode === 'buttons'
            ? hitMovePad(p.x, p.y, this.playHeight) : null;
        if (pad) {
            this.padPointer = true;
            this.left = false;
            this.right = false;
            this.pressLaneDir(pad === 'left' ? -1 : 1);
            return;
        }
        if (this.hitCombatChrome(p.x, p.y)) return;
        this.move(p.x);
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
        this.audio.unlock();
        if (e.keyCode === KeyCode.KEY_P || e.keyCode === KeyCode.ESCAPE) {
            if (this.leaderboardOpen) { this.closeLeaderboard(); return; }
            if (this.inCombat()) {
                if (this.controlPopupOpen) { this.closeControlPopup(); return; }
                this.togglePause();
                return;
            }
            if (this.outCtrl.settingsOpen) {
                this.handleOutOfMatchAction('settings-close');
                return;
            }
            if (this.outCtrl.devDebugOpen || this.outCtrl.stagesOpen || this.outCtrl.archiveOpen) {
                this.outCtrl.devDebugOpen = false;
                this.outCtrl.stagesOpen = false;
                this.outCtrl.archiveOpen = false;
                this.outCtrl.resetConfirmPending = false;
                this.renderDirty = true;
                this.readyRendered = false;
                this.syncOutOfMatchHitNodes();
                return;
            }
            if (this.outCtrl.heroDetailOpen || this.outCtrl.weaponDetailOpen || this.outCtrl.page === 'hero-detail' || this.outCtrl.page === 'weapon-detail') {
                this.outCtrl.handleAction('detail-back');
                this.renderDirty = true;
                this.readyRendered = false;
                this.syncOutOfMatchHitNodes();
            } else if (this.outCtrl.page !== 'lobby' && this.outCtrl.page !== 'results') {
                this.outCtrl.page = 'lobby';
                this.outCtrl.clearUpgradeFx();
                this.outCtrl.resetConfirmPending = false;
                this.renderDirty = true;
                this.readyRendered = false;
                this.syncOutOfMatchHitNodes();
            } else if (this.outCtrl.page === 'lobby' && this.outCtrl.lobbyInfoOpen) {
                this.outCtrl.lobbyInfoOpen = false;
                this.renderDirty = true;
                this.readyRendered = false;
                this.syncOutOfMatchHitNodes();
            }
            return;
        }
        if (e.keyCode === KeyCode.KEY_T && !this.paused && !this.controlPopupOpen) {
            void this.toggleLeaderboard();
            return;
        }
        if (this.isFrozen()) return;
        if ((e.keyCode === KeyCode.ARROW_LEFT || e.keyCode === KeyCode.KEY_A) && !this.left) this.pressLaneDir(-1);
        if ((e.keyCode === KeyCode.ARROW_RIGHT || e.keyCode === KeyCode.KEY_D) && !this.right) this.pressLaneDir(1);
        if (this.model.phase === 'playing' && !this.leaderboardOpen) {
            if (this.model.tutorialMode && this.model.tutorialStep === 'pick_blessing') {
                if (e.keyCode === KeyCode.DIGIT_1 || e.keyCode === KeyCode.KEY_J) { this.pickTutorialBlessing(0); return; }
                if (e.keyCode === KeyCode.DIGIT_2 || e.keyCode === KeyCode.KEY_K) { this.pickTutorialBlessing(1); return; }
                if (e.keyCode === KeyCode.DIGIT_3 || e.keyCode === KeyCode.KEY_L) { this.pickTutorialBlessing(2); return; }
                return;
            }
            if (e.keyCode === KeyCode.DIGIT_1 || e.keyCode === KeyCode.KEY_J) { this.triggerSkill(0); return; }
            if (e.keyCode === KeyCode.DIGIT_2 || e.keyCode === KeyCode.KEY_K) { this.triggerSkill(1); return; }
            if (e.keyCode === KeyCode.DIGIT_3 || e.keyCode === KeyCode.KEY_L) { this.triggerSkill(2); return; }
        }
        if ((e.keyCode === KeyCode.ENTER || e.keyCode === KeyCode.SPACE) && !this.inCombat() && !this.leaderboardOpen && !this.outCtrl.settingsOpen && !this.outCtrl.devDebugOpen) {
            if (this.outCtrl.page === 'lobby' && (!this.outCtrl.metaGuideStep || this.outCtrl.metaGuideStep === 'start-stage1')) {
                this.handleOutOfMatchAction('start-flow');
            } else if (this.outCtrl.page === 'results') {
                this.handleOutOfMatchAction('result-retry');
            }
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
        this.ads.destroy();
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
