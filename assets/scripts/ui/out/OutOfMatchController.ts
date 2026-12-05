import type { ZombieGateModel } from '../../core/ZombieGateModel';
import type { MetaProgressService } from '../../meta/MetaProgressService';
import type { ArchiveTab, HeroModelVersion, HeroTab, OutOfMatchPage, OutOfMatchState } from './OutOfMatchUi';
import {
    DEFAULT_PIXEL_QUALITY, controlModeLabel, pixelQualityLabel,
    type ControlMode, type PixelQuality,
} from '../combat/CombatHudUi';
import {
    computeNextGoalHint,
    getMaxUnlockedStage,
    isWeaponUnlocked,
    STAGES_PER_CHAPTER,
    type AffixId,
    type BlessingDef,
    type BlessingId,
    type HeroId,
    type RunSettlement,
    type TalentId,
    type WeaponId,
} from '../../meta/index';

export type OutOfMatchActionHooks = {
    onToggleLeaderboard?: () => void;
    onStartRun?: (blessingId: BlessingId | null) => void;
    onToggleControlMode?: () => ControlMode;
    onCyclePixelQuality?: () => PixelQuality;
    onToggleHeroModelVersion?: () => HeroModelVersion;
};

export type ActiveRunContext = {
    stage: number;
    heroId: HeroId;
    affixes: AffixId[];
    blessingId: BlessingId | null;
};

/**
 * Shared stateless-UI controller for all out-of-match pages, turntable preview,
 * pre-run blessings, run start, and post-run settlement.
 * Consumed by both Cocos (ZombieGateGame) and HTML Canvas preview.
 */
export class OutOfMatchController {
    page: OutOfMatchPage = 'lobby';
    lobbyInfoOpen = false;
    settingsOpen = false;
    stagePage = 0;
    heroTab: HeroTab = 'roster';
    previewHeroId: HeroId = 'fish';
    previewWeaponId: WeaponId = 'bushaoxin';
    previewYaw = 18;
    previewPitch: number;
    previewUserRotated = false;
    archiveTab: ArchiveTab = 'ach';
    blessingOffer: BlessingDef[] = [];
    activeRunContext: ActiveRunContext | null = null;
    lastSettlement: RunSettlement | null = null;
    toastText = '';
    toastTimer = 0;
    resetConfirmPending = false;
    showcaseClock = 0;

    private readonly defaultPitch: number;

    constructor(private readonly meta: MetaProgressService, defaultPitch = 6) {
        this.defaultPitch = defaultPitch;
        this.previewPitch = defaultPitch;
        this.syncFromSave();
    }

    syncFromSave() {
        const save = this.meta.getState();
        this.previewHeroId = save.selectedHero;
        this.previewWeaponId = save.selectedWeapon;
        this.stagePage = Math.floor((save.selectedStage - 1) / STAGES_PER_CHAPTER);
    }

    showToast(msg: string) {
        this.toastText = msg || '';
        this.toastTimer = 2.4;
    }

    resetPreviewPose() {
        this.previewYaw = 18;
        this.previewPitch = this.defaultPitch;
        this.previewUserRotated = false;
    }

    isTurntablePage(): boolean {
        return (this.page === 'heroes' && this.heroTab === 'roster') || this.page === 'weapons';
    }

    tick(dt: number, inCombat: boolean, previewDragging: boolean): boolean {
        let dirty = false;
        if (this.toastTimer > 0) {
            this.toastTimer = Math.max(0, this.toastTimer - dt);
            if (this.toastTimer === 0 && this.toastText) {
                this.toastText = '';
                dirty = true;
            }
        }
        if (!inCombat) {
            this.showcaseClock += dt;
            if (this.isTurntablePage() && !previewDragging && !this.previewUserRotated) {
                this.previewYaw = (this.previewYaw + dt * 22) % 360;
            }
        }
        return dirty;
    }

    dragPreviewYaw(dx: number, sensitivity = 0.65): boolean {
        if (Math.abs(dx) <= 0.5) return false;
        this.previewUserRotated = true;
        this.previewYaw = (this.previewYaw + dx * sensitivity) % 360;
        return true;
    }

    toViewState(
        model: ZombieGateModel,
        opts: {
            controlMode: ControlMode;
            pixelQuality?: PixelQuality;
            heroModelVersion?: HeroModelVersion;
            hasLive3dBackdrop?: boolean;
        },
    ): OutOfMatchState {
        const save = this.meta.getState();
        return {
            page: this.page,
            lobbyInfoOpen: this.lobbyInfoOpen,
            settingsOpen: this.settingsOpen,
            stagePage: this.stagePage,
            heroTab: this.heroTab,
            previewHeroId: this.previewHeroId,
            previewWeaponId: this.previewWeaponId,
            archiveTab: this.archiveTab,
            meta: save,
            blessingOffer: this.blessingOffer,
            lastSettlement: this.lastSettlement,
            result: model.phase === 'won' ? 'won' : model.phase === 'lost' ? 'lost' : null,
            bestScore: save.stats.bestScore,
            selectedWeaponTier: save.equippedWeapon,
            score: model.score,
            kills: model.kills,
            peakUnits: model.peakUnits,
            elapsed: model.elapsed,
            controlMode: opts.controlMode,
            pixelQuality: opts.pixelQuality ?? DEFAULT_PIXEL_QUALITY,
            heroModelVersion: opts.heroModelVersion ?? 'test',
            resetConfirmPending: this.resetConfirmPending,
            toast: this.toastText || undefined,
            hasLive3dBackdrop: opts.hasLive3dBackdrop,
            clock: this.showcaseClock,
        };
    }

    startRun(model: ZombieGateModel, blessingId: BlessingId | null) {
        const save = this.meta.getState();
        const cfg = this.meta.buildRunConfig(blessingId);
        this.activeRunContext = {
            stage: cfg.stage,
            heroId: cfg.heroId,
            affixes: save.activeAffixes.slice(),
            blessingId: cfg.blessingId,
        };
        this.lobbyInfoOpen = false;
        this.settingsOpen = false;
        this.resetConfirmPending = false;
        this.toastText = '';
        this.toastTimer = 0;
        model.start(cfg.stage, { runMods: cfg.runMods });
    }

    recordRunResult(model: ZombieGateModel): { settlement: RunSettlement; highestClearedStage: number } {
        const ctx = this.activeRunContext ?? {
            stage: model.stage,
            heroId: this.meta.getState().selectedHero,
            affixes: this.meta.getState().activeAffixes.slice(),
            blessingId: null,
        };
        const settlement = this.meta.recordRun({
            won: model.phase === 'won',
            stage: ctx.stage,
            heroId: ctx.heroId,
            score: model.score,
            kills: model.kills,
            peakUnits: model.peakUnits,
            elapsed: model.elapsed,
            affixes: ctx.affixes,
            blessingId: ctx.blessingId,
        });
        this.lastSettlement = settlement;
        const updated = this.meta.getState();
        this.stagePage = Math.floor((updated.selectedStage - 1) / STAGES_PER_CHAPTER);
        this.page = 'results';
        return { settlement, highestClearedStage: updated.highestClearedStage };
    }

    /**
     * Handle an out-of-match button action id.
     * Returns true when the caller should stop further state sync (e.g. run started or leaderboard toggled).
     */
    handleAction(id: string, hooks: OutOfMatchActionHooks = {}): boolean {
        if (id === 'leaderboard') {
            hooks.onToggleLeaderboard?.();
            return true;
        }
        if (id === 'toggle-lobby-info') {
            this.lobbyInfoOpen = !this.lobbyInfoOpen;
            return false;
        }
        if (this.page === 'lobby') this.lobbyInfoOpen = false;

        if (id === 'settings') {
            this.settingsOpen = !this.settingsOpen;
            this.resetConfirmPending = false;
            return false;
        }
        if (id === 'settings-close') {
            if (this.settingsOpen) {
                this.settingsOpen = false;
                this.resetConfirmPending = false;
            } else {
                this.page = 'lobby';
                this.resetConfirmPending = false;
            }
            return false;
        }

        if (id === 'lobby' || id === 'stages' || id === 'archive' || id === 'help') {
            this.page = id;
            this.settingsOpen = false;
            if (id === 'stages') {
                this.stagePage = Math.floor((this.meta.getState().selectedStage - 1) / STAGES_PER_CHAPTER);
            }
            this.resetConfirmPending = false;
        } else if (id === 'heroes') {
            if (this.page !== 'heroes') {
                this.previewHeroId = this.meta.getState().selectedHero;
                this.resetPreviewPose();
            }
            this.page = 'heroes';
            this.resetConfirmPending = false;
        } else if (id === 'weapons' || id === 'armory' || id === 'hero-tab-armory') {
            if (this.page !== 'weapons') {
                this.previewWeaponId = this.meta.getState().selectedWeapon;
                this.resetPreviewPose();
            }
            this.page = 'weapons';
            this.resetConfirmPending = false;
        } else if (id === 'talents' || id === 'hero-tab-talents') {
            this.page = 'heroes';
            this.heroTab = 'talents';
            this.resetConfirmPending = false;
        } else if (id === 'hero-tab-roster') {
            this.page = 'heroes';
            this.heroTab = 'roster';
        } else if (id.indexOf('preview-hero-') === 0) {
            this.previewHeroId = id.slice('preview-hero-'.length) as HeroId;
            this.resetPreviewPose();
        } else if (id === 'deploy-hero') {
            this.showToast(this.meta.selectHero(this.previewHeroId).message);
        } else if (id === 'hero-upgrade') {
            this.showToast(this.meta.upgradeHero(this.previewHeroId).message);
        } else if (id === 'hero-awaken') {
            this.showToast(this.meta.awakenHero(this.previewHeroId).message);
        } else if (id.indexOf('hero-upgrade-') === 0) {
            const heroId = id.slice('hero-upgrade-'.length) as HeroId;
            this.showToast(this.meta.upgradeHero(heroId).message);
        } else if (id.indexOf('hero-awaken-') === 0) {
            const heroId = id.slice('hero-awaken-'.length) as HeroId;
            this.showToast(this.meta.awakenHero(heroId).message);
        } else if (id.indexOf('select-hero-') === 0) {
            const heroId = id.slice('select-hero-'.length) as HeroId;
            this.previewHeroId = heroId;
            this.showToast(this.meta.selectHero(heroId).message);
        } else if (id.indexOf('preview-weapon-') === 0) {
            this.previewWeaponId = id.slice('preview-weapon-'.length) as WeaponId;
            this.resetPreviewPose();
        } else if (id === 'weapon-primary') {
            const save = this.meta.getState();
            const res = isWeaponUnlocked(save, this.previewWeaponId)
                ? this.meta.equipWeapon(this.previewWeaponId)
                : this.meta.unlockWeapon(this.previewWeaponId);
            this.showToast(res.message);
        } else if (id === 'weapon-upgrade') {
            this.showToast(this.meta.upgradeWeapon(this.previewWeaponId).message);
        } else if (id === 'weapon-awaken') {
            this.showToast(this.meta.awakenWeapon(this.previewWeaponId).message);
        } else if (id === 'back-lobby' || id === 'help-close' || id === 'result-home') {
            this.page = 'lobby';
            this.settingsOpen = false;
            this.resetConfirmPending = false;
        } else if (id === 'start-flow' || id === 'result-retry') {
            this.blessingOffer = this.meta.rollOffer();
            this.page = 'blessing';
        } else if (id === 'reroll-blessing') {
            const res = this.meta.rerollBlessings();
            if (res.ok && res.offer) this.blessingOffer = res.offer;
            this.showToast(res.message);
        } else if (id === 'skip-blessing') {
            hooks.onStartRun?.(null);
            return true;
        } else if (id.indexOf('pick-blessing-') === 0) {
            const idx = Number(id.slice('pick-blessing-'.length));
            const chosen = this.blessingOffer[idx];
            hooks.onStartRun?.(chosen ? chosen.id : null);
            return true;
        } else if (id.indexOf('upgrade-talent-') === 0) {
            this.showToast(this.meta.upgradeTalent(id.slice('upgrade-talent-'.length) as TalentId).message);
        } else if (id.indexOf('awaken-talent-') === 0) {
            this.showToast(this.meta.awakenTalent(id.slice('awaken-talent-'.length) as TalentId).message);
        } else if (id === 'respec-talents') {
            this.showToast(this.meta.respecTalents().message);
        } else if (id.indexOf('weapon-primary-') === 0) {
            const key = id.slice('weapon-primary-'.length);
            const save = this.meta.getState();
            const res = isWeaponUnlocked(save, key)
                ? this.meta.equipWeapon(key)
                : this.meta.unlockWeapon(key);
            this.showToast(res.message);
        } else if (id.indexOf('weapon-upgrade-') === 0) {
            const key = id.slice('weapon-upgrade-'.length);
            this.showToast(this.meta.upgradeWeapon(key).message);
        } else if (id.indexOf('weapon-awaken-') === 0) {
            const key = id.slice('weapon-awaken-'.length);
            this.showToast(this.meta.awakenWeapon(key).message);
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
            this.showToast(this.meta.toggleAffix(id.slice('toggle-affix-'.length) as AffixId).message);
        } else if (id === 'archive-tab-ach') {
            this.archiveTab = 'ach';
        } else if (id === 'archive-tab-bless') {
            this.archiveTab = 'bless';
        } else if (id.indexOf('unlock-blessing-') === 0) {
            this.showToast(this.meta.unlockBlessing(id.slice('unlock-blessing-'.length) as BlessingId).message);
        } else if (id === 'quick-upgrade' || id === 'result-upgrade') {
            const target = computeNextGoalHint(this.meta.getState()).targetPage;
            if (target === 'talents') {
                this.page = 'heroes';
                this.heroTab = 'talents';
            } else if (target === 'heroes') {
                this.page = 'heroes';
                this.heroTab = 'roster';
                this.previewHeroId = this.meta.getState().selectedHero;
                this.resetPreviewPose();
            } else if (target === 'weapons') {
                this.page = 'weapons';
                this.previewWeaponId = this.meta.getState().selectedWeapon;
                this.resetPreviewPose();
            } else {
                this.page = target;
            }
        } else if (id === 'toggle-hero-model') {
            if (hooks.onToggleHeroModelVersion) {
                const next = hooks.onToggleHeroModelVersion();
                this.showToast(next === 'legacy' ? '测试切换：已切回原版体素模型' : '测试切换：已切回新版高精模型');
            }
        } else if (id === 'setting-quality') {
            if (hooks.onCyclePixelQuality) {
                const next = hooks.onCyclePixelQuality();
                this.showToast(`画质已切换：${pixelQualityLabel(next)}`);
            }
        } else if (id === 'setting-0') {
            if (hooks.onToggleControlMode) {
                const next = hooks.onToggleControlMode();
                this.showToast(`已切换：${controlModeLabel(next)}`);
            }
        } else if (id === 'setting-reset') {
            if (!this.resetConfirmPending) {
                this.resetConfirmPending = true;
                this.showToast('再次点击以清空全部局外存档');
            } else {
                const res = this.meta.reset();
                this.resetConfirmPending = false;
                this.lastSettlement = null;
                this.syncFromSave();
                this.showToast(res.message);
            }
        }
        return false;
    }
}
