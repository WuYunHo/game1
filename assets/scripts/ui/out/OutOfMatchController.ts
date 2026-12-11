import type { ZombieGateModel } from '../../core/ZombieGateModel';
import type { MetaProgressService } from '../../meta/MetaProgressService';
import type {
    AdSlotRemainingMap, ArchiveTab, HelpTab, HeroModelVersion, HeroTab, MetaGuideStep, OutOfMatchFeedbackEvent,
    OutOfMatchPage, OutOfMatchState, TutorialResultSummary, UpgradeCelebrationKind,
    UpgradeCelebrationState,
} from './OutOfMatchTypes';
import {
    DEFAULT_PIXEL_QUALITY, controlModeLabel, pixelQualityLabel,
    type ControlMode, type PixelQuality,
} from '../combat/CombatHudUi';
import {
    ARMORY_DEFS,
    HERO_DEFS,
    computeNextGoalHint,
    getArmoryDef,
    getHeroAwakenLevel,
    getHeroDef,
    getHeroLevel,
    getMaxUnlockedStage,
    getTalentAwakenLevel,
    getWeaponAwakenLevel,
    getWeaponLevel,
    isHeroUnlocked,
    isWeaponUnlocked,
    shouldAutoLaunchTutorial,
    shouldGuidePostTutorialMeta,
    STAGES_PER_CHAPTER,
    VISA_CHARGE_MAX,
    type AffixId,
    type BlessingDef,
    type BlessingId,
    type HeroId,
    type RunSettlement,
    type TalentId,
    type WeaponId,
} from '../../meta/index';

export type OutOfMatchRewardedSlot = 'blessing_all' | 'weapon_trial' | 'result_double';

export type OutOfMatchActionHooks = {
    onToggleLeaderboard?: () => void;
    onStartRun?: (blessingId: BlessingId | null, extraBlessingIds?: BlessingId[]) => void;
    onStartDailyChallenge?: () => void;
    onStartTutorial?: (isReplay: boolean) => void;
    onResetAccount?: () => void;
    onToggleControlMode?: () => ControlMode;
    onCyclePixelQuality?: () => PixelQuality;
    onToggleHeroModelVersion?: () => HeroModelVersion;
    onRequestRewardedAd?: (slot: OutOfMatchRewardedSlot, onRewarded: () => void) => void;
    onShareBattleReport?: (info: {
        mode: 'stage' | 'daily';
        stage: number;
        score: number;
        peakUnits: number;
        won: boolean;
    }) => void;
    onSidebarBonusClaimed?: () => void;
    onFeedback?: (event: OutOfMatchFeedbackEvent) => void;
};

export type ActiveRunContext = {
    stage: number;
    heroId: HeroId;
    affixes: AffixId[];
    blessingId: BlessingId | null;
    extraBlessingIds?: BlessingId[];
    isDailyChallenge?: boolean;
    trialWeaponId?: WeaponId | null;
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
    devDebugOpen = false;
    stagesOpen = false;
    archiveOpen = false;
    heroDetailOpen = false;
    weaponDetailOpen = false;
    archivePage = 0;
    stagePage = 0;
    heroTab: HeroTab = 'roster';
    previewHeroId: HeroId = 'fish';
    previewWeaponId: WeaponId = 'bushaoxin';
    previewYaw = 18;
    previewPitch: number;
    previewUserRotated = false;
    archiveTab: ArchiveTab = 'ach';
    helpTab: HelpTab = 'basics';
    metaGuideStep: MetaGuideStep = null;
    tutorialResult: TutorialResultSummary | null = null;
    blessingOffer: BlessingDef[] = [];
    activeRunContext: ActiveRunContext | null = null;
    lastSettlement: RunSettlement | null = null;
    lastRunScore = 0;
    lastRunPeakUnits = 0;
    trialWeaponId: WeaponId | null = null;
    resultAdClaimed = false;
    sidebarBonusAvailable = false;
    dailyChallengerScore: number | null = null;
    toastText = '';
    toastTimer = 0;
    resetConfirmPending = false;
    showcaseClock = 0;
    upgradeFx: UpgradeCelebrationState | null = null;
    private upgradeBurstSeq = 0;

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

    clearUpgradeFx() {
        this.upgradeFx = null;
    }

    triggerUpgradeFx(opts: {
        kind: UpgradeCelebrationKind;
        targetId: HeroId | WeaponId;
        title: string;
        subtitle: string;
        statPopup: string;
        accent: string;
        duration?: number;
        isMaxLevel?: boolean;
    }) {
        this.upgradeBurstSeq += 1;
        const isAwaken = opts.kind === 'hero-awaken' || opts.kind === 'weapon-awaken';
        this.upgradeFx = {
            kind: opts.kind,
            targetId: opts.targetId,
            title: opts.title,
            subtitle: opts.subtitle,
            statPopup: opts.statPopup,
            accent: opts.accent,
            elapsed: 0,
            duration: opts.duration ?? (isAwaken ? 2.25 : 1.68),
            burstId: this.upgradeBurstSeq,
            isMaxLevel: opts.isMaxLevel,
        };
        this.previewUserRotated = false;
    }

    isTurntablePage(): boolean {
        if (this.settingsOpen || this.devDebugOpen || this.stagesOpen || this.archiveOpen) return false;
        return this.heroDetailOpen
            || this.weaponDetailOpen
            || (this.page === 'heroes' && this.heroTab === 'roster')
            || this.page === 'hero-detail'
            || this.page === 'weapons'
            || this.page === 'weapon-detail';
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
        if (this.upgradeFx) {
            this.upgradeFx.elapsed += dt;
            const u = Math.min(1, this.upgradeFx.elapsed / Math.max(0.2, this.upgradeFx.duration));
            const isAwaken = this.upgradeFx.kind === 'hero-awaken' || this.upgradeFx.kind === 'weapon-awaken';
            const spinBurst = (isAwaken ? 680 : 460) * Math.pow(1 - u, 2.4);
            if (!previewDragging) {
                this.previewYaw = (this.previewYaw + dt * spinBurst) % 360;
            }
            dirty = true;
            if (this.upgradeFx.elapsed >= this.upgradeFx.duration) {
                this.upgradeFx = null;
            }
        }
        if (!inCombat) {
            this.showcaseClock += dt;
            if (this.metaGuideStep !== null) {
                dirty = true;
            }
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
            adSlotRemaining?: AdSlotRemainingMap;
            rewardedAdsEnabled?: boolean;
        },
    ): OutOfMatchState {
        const save = this.meta.getState();
        const dailySpec = this.meta.getDailyChallengeSpec();
        return {
            page: this.page,
            lobbyInfoOpen: this.lobbyInfoOpen,
            settingsOpen: this.settingsOpen,
            devDebugOpen: this.devDebugOpen,
            stagesOpen: this.stagesOpen,
            archiveOpen: this.archiveOpen,
            heroDetailOpen: this.heroDetailOpen,
            weaponDetailOpen: this.weaponDetailOpen,
            archivePage: this.archivePage,
            stagePage: this.stagePage,
            heroTab: this.heroTab,
            previewHeroId: this.previewHeroId,
            previewWeaponId: this.previewWeaponId,
            archiveTab: this.archiveTab,
            helpTab: this.helpTab,
            metaGuideStep: this.metaGuideStep,
            tutorialResult: this.tutorialResult,
            lastDeathCause: model.lastDeathCause,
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
            upgradeFx: this.upgradeFx,
            trialWeaponId: this.trialWeaponId,
            resultAdClaimed: this.resultAdClaimed,
            sidebarBonusAvailable: this.sidebarBonusAvailable && !dailySpec.sidebarBonusClaimed,
            dailyChallengerScore: this.dailyChallengerScore,
            adSlotRemaining: opts.adSlotRemaining,
            rewardedAdsEnabled: opts.rewardedAdsEnabled,
        };
    }

    shouldAutoStartTutorial(): boolean {
        return shouldAutoLaunchTutorial(this.meta.getState());
    }

    startTutorialRun(model: ZombieGateModel) {
        const save = this.meta.getState();
        const heroDef = getHeroDef(save.selectedHero);
        const weaponDef = getArmoryDef(save.selectedWeapon ?? save.equippedWeapon);
        this.activeRunContext = null;
        this.tutorialResult = null;
        this.metaGuideStep = null;
        this.lobbyInfoOpen = false;
        this.settingsOpen = false;
        this.devDebugOpen = false;
        this.stagesOpen = false;
        this.archiveOpen = false;
        this.heroDetailOpen = false;
        this.weaponDetailOpen = false;
        this.resetConfirmPending = false;
        this.toastText = '';
        this.toastTimer = 0;
        this.upgradeFx = null;
        model.startTutorial({
            runMods: {
                heroId: heroDef.id,
                heroName: heroDef.name,
                heroAsset: heroDef.asset,
                weaponId: weaponDef.id,
                weaponName: weaponDef.name,
                weaponAsset: weaponDef.asset,
                weaponColor: weaponDef.color,
            },
        });
    }

    skipTutorialRun(model: ZombieGateModel) {
        this.meta.completeTutorial({ skipped: true, grantReward: false });
        model.tutorialMode = false;
        model.phase = 'ready';
        this.metaGuideStep = null;
        this.tutorialResult = null;
        this.page = 'lobby';
        this.showToast('已跳过新手教学（可在「设置」中随时重温）');
    }

    startRun(
        model: ZombieGateModel,
        blessingId: BlessingId | null,
        opts: {
            extraBlessingIds?: readonly BlessingId[];
            isDailyChallenge?: boolean;
            allowRevive?: boolean;
        } = {},
    ): boolean {
        const save = this.meta.getState();
        const isDaily = Boolean(opts.isDailyChallenge);
        if (isDaily) {
            const check = this.meta.canStartDailyChallenge();
            if (!check.ok) {
                this.showToast(check.reason || '今日每日挑战次数已用完');
                return false;
            }
        }
        const consumedTrial = isDaily ? null : this.trialWeaponId;
        if (!isDaily) this.trialWeaponId = null;

        const cfg = this.meta.buildRunConfig(isDaily ? null : blessingId, Date.now(), {
            extraBlessingIds: isDaily ? undefined : opts.extraBlessingIds,
            isDailyChallenge: isDaily,
            trialWeaponId: consumedTrial,
            allowRevive: !isDaily && (opts.allowRevive ?? true),
        });
        const activeAffixes = isDaily
            ? [this.meta.getDailyChallengeSpec().weekdayAffixId]
            : save.activeAffixes.slice();
        this.activeRunContext = {
            stage: cfg.stage,
            heroId: cfg.heroId,
            affixes: activeAffixes,
            blessingId: cfg.blessingId,
            extraBlessingIds: cfg.blessingIds && cfg.blessingIds.length > 1 ? cfg.blessingIds.slice(1) : undefined,
            isDailyChallenge: isDaily,
            trialWeaponId: cfg.trialWeaponId ?? null,
        };
        this.resultAdClaimed = false;
        this.tutorialResult = null;
        this.lobbyInfoOpen = false;
        this.settingsOpen = false;
        this.devDebugOpen = false;
        this.stagesOpen = false;
        this.archiveOpen = false;
        this.heroDetailOpen = false;
        this.weaponDetailOpen = false;
        this.resetConfirmPending = false;
        this.toastText = '';
        this.toastTimer = 0;
        this.upgradeFx = null;
        model.start(cfg.stage, { runMods: cfg.runMods });
        return true;
    }

    recordRunResult(model: ZombieGateModel): {
        settlement: RunSettlement | null;
        highestClearedStage: number;
        isTutorial?: boolean;
        isDailyChallenge?: boolean;
        tutorialRewardRice?: number;
    } {
        if (model.tutorialMode) {
            const { state: updated, rewardRice } = this.meta.completeTutorial({
                skipped: false,
                grantReward: true,
            });
            this.lastSettlement = null;
            this.resultAdClaimed = false;
            this.tutorialResult = {
                rewardRice,
                isFirstCompletion: rewardRice > 0 && shouldGuidePostTutorialMeta(updated),
                kills: model.kills,
                peakUnits: model.peakUnits,
                elapsed: model.elapsed,
            };
            this.page = 'results';
            return {
                settlement: null,
                highestClearedStage: updated.highestClearedStage,
                isTutorial: true,
                isDailyChallenge: false,
                tutorialRewardRice: rewardRice,
            };
        }
        this.tutorialResult = null;
        const ctx = this.activeRunContext ?? {
            stage: model.stage,
            heroId: this.meta.getState().selectedHero,
            affixes: this.meta.getState().activeAffixes.slice(),
            blessingId: null,
            isDailyChallenge: model.isDailyChallenge,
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
            extraBlessingIds: ctx.extraBlessingIds,
            isDailyChallenge: Boolean(ctx.isDailyChallenge),
        });
        this.lastSettlement = settlement;
        this.lastRunScore = Math.floor(model.score);
        this.lastRunPeakUnits = Math.floor(model.peakUnits);
        this.resultAdClaimed = false;
        const updated = this.meta.getState();
        this.stagePage = Math.floor((updated.selectedStage - 1) / STAGES_PER_CHAPTER);
        this.page = 'results';
        return {
            settlement,
            highestClearedStage: updated.highestClearedStage,
            isTutorial: false,
            isDailyChallenge: Boolean(ctx.isDailyChallenge),
        };
    }

    private executeHeroPrimary(heroId: HeroId, hooks: OutOfMatchActionHooks) {
        const save = this.meta.getState();
        const wasUnlocked = isHeroUnlocked(save, heroId);
        const res = wasUnlocked
            ? this.meta.selectHero(heroId)
            : this.meta.unlockHero(heroId);
        this.showToast(res.message);
        if (!res.ok) {
            hooks.onFeedback?.({ type: 'error' });
            return;
        }
        if (!wasUnlocked) {
            const def = getHeroDef(heroId);
            this.triggerUpgradeFx({
                kind: 'hero-unlock',
                targetId: def.id,
                title: '✦ 英雄集结 · 新角色解锁 ✦',
                subtitle: `${def.name} · ${def.skills.length}专属技能`,
                statPopup: def.skillSummary,
                accent: def.accent,
                duration: 1.9,
            });
            hooks.onFeedback?.({ type: 'hero-unlock', heroId: def.id });
        }
    }

    private executeHeroUpgrade(heroId: HeroId, hooks: OutOfMatchActionHooks) {
        const beforeLv = getHeroLevel(this.meta.getState(), heroId);
        const res = this.meta.upgradeHero(heroId);
        this.showToast(res.message);
        if (!res.ok) {
            hooks.onFeedback?.({ type: 'error' });
            return;
        }
        const def = getHeroDef(heroId);
        const newLv = getHeroLevel(res.state, heroId);
        const isMax = newLv >= def.maxLevel;
        this.triggerUpgradeFx({
            kind: 'hero-upgrade',
            targetId: heroId,
            title: isMax ? '★ 满级突破 · 可觉醒 ★' : '▲ LEVEL UP · 英雄升级 ▲',
            subtitle: `${def.name}  LV.${beforeLv} → LV.${newLv}`,
            statPopup: '火力 +10% · 技能威力 +12% · 上限 +2 · 米饭 +5%',
            accent: def.accent,
            isMaxLevel: isMax,
        });
        hooks.onFeedback?.({ type: 'hero-upgrade', heroId, newLevel: newLv, isMax });
    }

    private executeHeroAwaken(heroId: HeroId, hooks: OutOfMatchActionHooks) {
        const beforeAw = getHeroAwakenLevel(this.meta.getState(), heroId);
        const res = this.meta.awakenHero(heroId);
        this.showToast(res.message);
        if (!res.ok) {
            hooks.onFeedback?.({ type: 'error' });
            return;
        }
        const def = getHeroDef(heroId);
        const newAw = getHeroAwakenLevel(res.state, heroId);
        this.triggerUpgradeFx({
            kind: 'hero-awaken',
            targetId: heroId,
            title: '✦ ★ 核心觉醒突破 ★ ✦',
            subtitle: `${def.name}  觉${beforeAw} → 觉${newAw}`,
            statPopup: `永久获得：${def.awakenShortTrait}`,
            accent: '#d996ff',
            duration: 2.3,
        });
        hooks.onFeedback?.({ type: 'hero-awaken', heroId, awakenLevel: newAw });
    }

    private executeWeaponPrimary(weaponId: WeaponId, hooks: OutOfMatchActionHooks) {
        const save = this.meta.getState();
        const wasUnlocked = isWeaponUnlocked(save, weaponId);
        const res = wasUnlocked
            ? this.meta.equipWeapon(weaponId)
            : this.meta.unlockWeapon(weaponId);
        this.showToast(res.message);
        if (!res.ok) {
            hooks.onFeedback?.({ type: 'error' });
            return;
        }
        if (!wasUnlocked) {
            const def = getArmoryDef(weaponId);
            this.triggerUpgradeFx({
                kind: 'weapon-unlock',
                targetId: def.id,
                title: '✦ 军械库解封 · 武器解锁 ✦',
                subtitle: `${def.name} · ${def.codename}`,
                statPopup: def.shortTrait,
                accent: def.color,
                duration: 1.9,
            });
            hooks.onFeedback?.({ type: 'weapon-unlock', weaponId: def.id });
        }
    }

    private executeWeaponUpgrade(weaponId: WeaponId | string, hooks: OutOfMatchActionHooks) {
        const def = getArmoryDef(weaponId);
        const beforeLv = getWeaponLevel(this.meta.getState(), def.id);
        const res = this.meta.upgradeWeapon(def.id);
        this.showToast(res.message);
        if (!res.ok) {
            hooks.onFeedback?.({ type: 'error' });
            return;
        }
        const newLv = getWeaponLevel(res.state, def.id);
        const isMax = newLv >= def.maxLevel;
        this.triggerUpgradeFx({
            kind: 'weapon-upgrade',
            targetId: def.id,
            title: isMax ? '★ 极限满阶 · 可觉醒 ★' : '▲ OVERCLOCK · 武器强化 ▲',
            subtitle: `${def.name}  LV.${beforeLv} → LV.${newLv}`,
            statPopup: '武器伤害 +18% · 射速 +5%',
            accent: def.color,
            isMaxLevel: isMax,
        });
        hooks.onFeedback?.({ type: 'weapon-upgrade', weaponId: def.id, newLevel: newLv, isMax });
    }

    private executeWeaponAwaken(weaponId: WeaponId | string, hooks: OutOfMatchActionHooks) {
        const def = getArmoryDef(weaponId);
        const beforeAw = getWeaponAwakenLevel(this.meta.getState(), def.id);
        const res = this.meta.awakenWeapon(def.id);
        this.showToast(res.message);
        if (!res.ok) {
            hooks.onFeedback?.({ type: 'error' });
            return;
        }
        const newAw = getWeaponAwakenLevel(res.state, def.id);
        this.triggerUpgradeFx({
            kind: 'weapon-awaken',
            targetId: def.id,
            title: '✦ ★ 武器核心觉醒 ★ ✦',
            subtitle: `${def.name}  觉${beforeAw} → 觉${newAw}`,
            statPopup: '永久 伤害+28% · 射速+5% · 射程+0.3格',
            accent: '#d996ff',
            duration: 2.3,
        });
        hooks.onFeedback?.({ type: 'weapon-awaken', weaponId: def.id, awakenLevel: newAw });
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

        if (id === 'start-daily-challenge') {
            const check = this.meta.canStartDailyChallenge();
            if (!check.ok) {
                this.showToast(check.reason || '今日每日挑战次数已用完');
                hooks.onFeedback?.({ type: 'error' });
                return false;
            }
            if (hooks.onStartDailyChallenge) {
                hooks.onStartDailyChallenge();
                return true;
            }
            this.showToast('即将进入每日同图挑战');
            return false;
        }
        if (id === 'claim-sidebar-bonus') {
            const res = this.meta.claimSidebarBonus();
            this.showToast(res.message);
            if (res.ok) {
                this.sidebarBonusAvailable = false;
                hooks.onSidebarBonusClaimed?.();
            } else {
                hooks.onFeedback?.({ type: 'error' });
            }
            return false;
        }
        if (id === 'ad-blessing-all') {
            if (this.blessingOffer.length === 0) return false;
            if (!hooks.onRequestRewardedAd) {
                this.showToast('当前环境未接入视频广告服务');
                return false;
            }
            hooks.onRequestRewardedAd('blessing_all', () => {
                this.meta.markTutorialTipSeen('blessing_intro');
                const ids = this.blessingOffer.map(b => b.id);
                hooks.onStartRun?.(ids[0] ?? null, ids.slice(1));
            });
            return true;
        }
        if (id === 'ad-weapon-trial') {
            const wId = this.previewWeaponId;
            const save = this.meta.getState();
            const def = getArmoryDef(wId);
            if (isWeaponUnlocked(save, wId)) {
                this.showToast(`「${def.name}」已解锁，可直接装备！`);
                return false;
            }
            if (this.trialWeaponId === wId) {
                this.showToast(`「${def.name}」本局满阶试用已就绪，去大厅开战即可体验！`);
                return false;
            }
            if (!hooks.onRequestRewardedAd) {
                this.showToast('当前环境未接入视频广告服务');
                return false;
            }
            hooks.onRequestRewardedAd('weapon_trial', () => {
                this.trialWeaponId = wId;
                this.showToast(`已激活「${def.name}」LV.5 满阶试用（下一场主线生效）！`);
                hooks.onFeedback?.({ type: 'weapon-unlock', weaponId: wId });
            });
            return true;
        }
        if (id === 'ad-result-double-rice') {
            if (this.resultAdClaimed) {
                this.showToast('本局视频翻倍奖励已领取');
                return false;
            }
            const settlement = this.lastSettlement;
            const riceGain = (settlement?.riceEarned ?? 0) + (settlement?.riceFromAchievements ?? 0);
            if (riceGain <= 0) {
                this.showToast('本局无可翻倍米饭');
                return false;
            }
            if (!hooks.onRequestRewardedAd) {
                this.showToast('当前环境未接入视频广告服务');
                return false;
            }
            hooks.onRequestRewardedAd('result_double', () => {
                if (this.resultAdClaimed) return;
                const res = this.meta.applyDoubleRice(riceGain);
                if (res.ok) {
                    this.resultAdClaimed = true;
                    this.showToast(res.message);
                } else {
                    this.showToast(res.message);
                }
            });
            return true;
        }
        if (id === 'ad-result-fill-charge') {
            if (this.resultAdClaimed) {
                this.showToast('本局视频奖励已领取');
                return false;
            }
            if (this.meta.getState().visaCharge < VISA_CHARGE_MAX - 1) {
                this.showToast(`保底充能需满 ${VISA_CHARGE_MAX - 1}/${VISA_CHARGE_MAX} 才可补核`);
                return false;
            }
            if (!hooks.onRequestRewardedAd) {
                this.showToast('当前环境未接入视频广告服务');
                return false;
            }
            hooks.onRequestRewardedAd('result_double', () => {
                if (this.resultAdClaimed) return;
                const res = this.meta.applyFillVisaCharge();
                if (res.ok) {
                    this.resultAdClaimed = true;
                    this.showToast(res.message);
                } else {
                    this.showToast(res.message);
                }
            });
            return true;
        }
        if (id === 'result-share') {
            const settlement = this.lastSettlement;
            const isDaily = Boolean(settlement?.isDailyChallenge);
            hooks.onShareBattleReport?.({
                mode: isDaily ? 'daily' : 'stage',
                stage: settlement?.stage ?? this.meta.getState().selectedStage,
                score: this.lastRunScore,
                peakUnits: Math.max(1, this.lastRunPeakUnits),
                won: Boolean(settlement?.won),
            });
            this.showToast(isDaily ? '已生成每日同图单挑卡（无奖纯比拼）' : '已生成深海战绩炫耀卡（无奖纯比拼）');
            return false;
        }

        if (id === 'settings') {
            this.settingsOpen = !this.settingsOpen;
            this.devDebugOpen = false;
            if (this.settingsOpen) {
                this.stagesOpen = false;
                this.archiveOpen = false;
                this.heroDetailOpen = false;
                this.weaponDetailOpen = false;
                if (this.metaGuideStep === 'open-settings') {
                    this.metaGuideStep = 'settings-inspect';
                }
            } else if (this.metaGuideStep === 'settings-inspect') {
                this.metaGuideStep = 'start-stage1';
            }
            this.resetConfirmPending = false;
            return false;
        }
        if (id === 'settings-guide-done' || id === 'settings-close' || id.indexOf('settings-close-mask-') === 0) {
            this.devDebugOpen = false;
            if (this.metaGuideStep === 'settings-inspect') {
                this.settingsOpen = false;
                this.resetConfirmPending = false;
                this.metaGuideStep = 'start-stage1';
                return false;
            }
            if (this.settingsOpen) {
                this.settingsOpen = false;
                this.resetConfirmPending = false;
            } else {
                this.page = 'lobby';
                this.resetConfirmPending = false;
            }
            return false;
        }
        if (id === 'setting-dev-debug') {
            this.devDebugOpen = true;
            this.settingsOpen = false;
            this.stagesOpen = false;
            this.archiveOpen = false;
            this.heroDetailOpen = false;
            this.weaponDetailOpen = false;
            this.resetConfirmPending = false;
            return false;
        }
        if (id === 'dev-debug-back') {
            this.devDebugOpen = false;
            this.resetConfirmPending = false;
            if (this.page !== 'settings') {
                this.settingsOpen = true;
            }
            return false;
        }
        if (id === 'dev-debug-close' || id.indexOf('dev-debug-close-mask-') === 0) {
            this.devDebugOpen = false;
            this.settingsOpen = false;
            this.resetConfirmPending = false;
            return false;
        }
        if (id === 'dev-add-rice') {
            const res = this.meta.grantDebugRice();
            this.showToast(res.message);
            return false;
        }
        if (id === 'dev-add-visa') {
            const res = this.meta.grantDebugVisaCores();
            this.showToast(res.message);
            return false;
        }
        if (id === 'dev-reset-tutorial') {
            this.meta.reset();
            hooks.onResetAccount?.();
            this.devDebugOpen = false;
            this.settingsOpen = false;
            this.stagesOpen = false;
            this.archiveOpen = false;
            this.heroDetailOpen = false;
            this.weaponDetailOpen = false;
            this.lobbyInfoOpen = false;
            this.resetConfirmPending = false;
            this.lastSettlement = null;
            this.tutorialResult = null;
            this.metaGuideStep = null;
            this.blessingOffer = [];
            this.activeRunContext = null;
            this.upgradeFx = null;
            this.page = 'lobby';
            this.syncFromSave();
            this.resetPreviewPose();
            if (hooks.onStartTutorial) {
                hooks.onStartTutorial(false);
                return true;
            }
            this.showToast('账号已刷新，即将进入新手教程');
            return false;
        }
        if (id === 'stages') {
            this.stagesOpen = !this.stagesOpen;
            if (this.stagesOpen) {
                this.settingsOpen = false;
                this.devDebugOpen = false;
                this.archiveOpen = false;
                this.heroDetailOpen = false;
                this.weaponDetailOpen = false;
                this.stagePage = Math.floor((this.meta.getState().selectedStage - 1) / STAGES_PER_CHAPTER);
            }
            this.upgradeFx = null;
            this.resetConfirmPending = false;
            return false;
        }
        if (id === 'stages-close' || id.indexOf('stages-close-mask-') === 0) {
            this.stagesOpen = false;
            if (this.page === 'stages') this.page = 'lobby';
            this.resetConfirmPending = false;
            return false;
        }
        if (id === 'archive') {
            this.archiveOpen = !this.archiveOpen;
            if (this.archiveOpen) {
                this.settingsOpen = false;
                this.devDebugOpen = false;
                this.stagesOpen = false;
                this.heroDetailOpen = false;
                this.weaponDetailOpen = false;
                this.archivePage = 0;
            }
            this.upgradeFx = null;
            this.resetConfirmPending = false;
            return false;
        }
        if (id === 'archive-close' || id.indexOf('archive-close-mask-') === 0) {
            this.archiveOpen = false;
            if (this.page === 'archive') this.page = 'lobby';
            this.resetConfirmPending = false;
            return false;
        }

        if (id === 'tutorial-go-upgrade') {
            this.tutorialResult = null;
            this.settingsOpen = false;
            this.devDebugOpen = false;
            this.stagesOpen = false;
            this.archiveOpen = false;
            this.heroDetailOpen = false;
            this.weaponDetailOpen = false;
            this.upgradeFx = null;
            const save = this.meta.getState();
            const canBuyStart = (save.talents.squad_start ?? 0) === 0 && save.rice >= 35;
            if (canBuyStart) {
                this.page = 'heroes';
                this.heroTab = 'talents';
                this.metaGuideStep = 'talent-upgrade';
            } else {
                this.page = 'lobby';
                this.metaGuideStep = 'open-settings';
            }
            return false;
        }
        if (id === 'tutorial-skip-meta') {
            this.meta.completeTutorialGuide();
            this.metaGuideStep = null;
            this.tutorialResult = null;
            this.settingsOpen = false;
            this.page = 'lobby';
            this.showToast('新手引导已完成，自由探索深海吧！');
            return false;
        }
        if (id === 'replay-tutorial' || id === 'setting-tutorial') {
            this.settingsOpen = false;
            this.devDebugOpen = false;
            this.stagesOpen = false;
            this.archiveOpen = false;
            this.heroDetailOpen = false;
            this.weaponDetailOpen = false;
            this.tutorialResult = null;
            this.metaGuideStep = null;
            if (hooks.onStartTutorial) {
                hooks.onStartTutorial(true);
                return true;
            }
            return false;
        }
        if (id === 'help-tab-basics' || id === 'help-tab-combat' || id === 'help-tab-meta') {
            this.helpTab = id.slice('help-tab-'.length) as HelpTab;
            return false;
        }

        if (id === 'lobby' || id === 'help') {
            if (id === 'lobby' && this.metaGuideStep === 'go-lobby') {
                this.metaGuideStep = 'open-settings';
            }
            this.page = id;
            this.settingsOpen = false;
            this.devDebugOpen = false;
            this.stagesOpen = false;
            this.archiveOpen = false;
            this.heroDetailOpen = false;
            this.weaponDetailOpen = false;
            this.upgradeFx = null;
            this.resetConfirmPending = false;
        } else if (id === 'heroes') {
            if (this.page !== 'heroes' && this.page !== 'hero-detail') {
                this.previewHeroId = this.meta.getState().selectedHero;
                this.resetPreviewPose();
            }
            this.page = 'heroes';
            this.settingsOpen = false;
            this.devDebugOpen = false;
            this.stagesOpen = false;
            this.archiveOpen = false;
            this.heroDetailOpen = false;
            this.weaponDetailOpen = false;
            this.upgradeFx = null;
            this.resetConfirmPending = false;
        } else if (id === 'open-hero-detail') {
            this.page = 'heroes';
            this.heroTab = 'roster';
            this.heroDetailOpen = true;
            this.weaponDetailOpen = false;
            this.settingsOpen = false;
            this.devDebugOpen = false;
            this.stagesOpen = false;
            this.archiveOpen = false;
            this.upgradeFx = null;
            this.resetPreviewPose();
            this.resetConfirmPending = false;
        } else if (id.indexOf('open-hero-detail-') === 0) {
            this.previewHeroId = id.slice('open-hero-detail-'.length) as HeroId;
            this.page = 'heroes';
            this.heroTab = 'roster';
            this.heroDetailOpen = true;
            this.weaponDetailOpen = false;
            this.settingsOpen = false;
            this.devDebugOpen = false;
            this.stagesOpen = false;
            this.archiveOpen = false;
            this.upgradeFx = null;
            this.resetPreviewPose();
            this.resetConfirmPending = false;
        } else if (id === 'detail-prev-hero' || id === 'detail-next-hero') {
            const idx = Math.max(0, HERO_DEFS.findIndex(h => h.id === this.previewHeroId));
            const step = id === 'detail-next-hero' ? 1 : -1;
            const nextIdx = (idx + step + HERO_DEFS.length) % HERO_DEFS.length;
            this.previewHeroId = HERO_DEFS[nextIdx].id;
            this.upgradeFx = null;
            this.resetPreviewPose();
        } else if (id === 'weapons' || id === 'armory' || id === 'hero-tab-armory') {
            if (this.page !== 'weapons' && this.page !== 'weapon-detail') {
                this.previewWeaponId = this.meta.getState().selectedWeapon;
                this.resetPreviewPose();
            }
            this.page = 'weapons';
            this.settingsOpen = false;
            this.devDebugOpen = false;
            this.stagesOpen = false;
            this.archiveOpen = false;
            this.heroDetailOpen = false;
            this.weaponDetailOpen = false;
            this.upgradeFx = null;
            this.resetConfirmPending = false;
        } else if (id === 'open-weapon-detail') {
            this.page = 'weapons';
            this.weaponDetailOpen = true;
            this.heroDetailOpen = false;
            this.settingsOpen = false;
            this.devDebugOpen = false;
            this.stagesOpen = false;
            this.archiveOpen = false;
            this.upgradeFx = null;
            this.resetPreviewPose();
            this.resetConfirmPending = false;
        } else if (id.indexOf('open-weapon-detail-') === 0) {
            this.previewWeaponId = id.slice('open-weapon-detail-'.length) as WeaponId;
            this.page = 'weapons';
            this.weaponDetailOpen = true;
            this.heroDetailOpen = false;
            this.settingsOpen = false;
            this.devDebugOpen = false;
            this.stagesOpen = false;
            this.archiveOpen = false;
            this.upgradeFx = null;
            this.resetPreviewPose();
            this.resetConfirmPending = false;
        } else if (id === 'detail-prev-weapon' || id === 'detail-next-weapon') {
            const idx = Math.max(0, ARMORY_DEFS.findIndex(w => w.id === this.previewWeaponId));
            const step = id === 'detail-next-weapon' ? 1 : -1;
            const nextIdx = (idx + step + ARMORY_DEFS.length) % ARMORY_DEFS.length;
            this.previewWeaponId = ARMORY_DEFS[nextIdx].id;
            this.upgradeFx = null;
            this.resetPreviewPose();
        } else if (id === 'detail-back' || id.indexOf('detail-back-mask-') === 0) {
            this.upgradeFx = null;
            this.resetConfirmPending = false;
            if (this.heroDetailOpen || this.page === 'hero-detail') {
                this.heroDetailOpen = false;
                this.page = 'heroes';
                this.heroTab = 'roster';
            } else if (this.weaponDetailOpen || this.page === 'weapon-detail') {
                this.weaponDetailOpen = false;
                this.page = 'weapons';
            } else {
                this.page = 'lobby';
            }
        } else if (id === 'talents' || id === 'hero-tab-talents') {
            this.page = 'heroes';
            this.heroTab = 'talents';
            this.heroDetailOpen = false;
            this.weaponDetailOpen = false;
            this.upgradeFx = null;
            this.resetConfirmPending = false;
        } else if (id === 'hero-tab-roster') {
            this.page = 'heroes';
            this.heroTab = 'roster';
            this.heroDetailOpen = false;
            this.weaponDetailOpen = false;
            this.upgradeFx = null;
        } else if (id.indexOf('preview-hero-') === 0) {
            const clickedId = id.slice('preview-hero-'.length) as HeroId;
            if (this.previewHeroId !== clickedId) {
                this.previewHeroId = clickedId;
                this.resetPreviewPose();
            }
            this.page = 'heroes';
            this.heroTab = 'roster';
            this.heroDetailOpen = true;
            this.weaponDetailOpen = false;
            this.settingsOpen = false;
            this.devDebugOpen = false;
            this.stagesOpen = false;
            this.archiveOpen = false;
            this.upgradeFx = null;
            this.resetConfirmPending = false;
        } else if (id === 'deploy-hero' || id === 'unlock-hero') {
            this.executeHeroPrimary(this.previewHeroId, hooks);
        } else if (id === 'hero-upgrade') {
            this.executeHeroUpgrade(this.previewHeroId, hooks);
        } else if (id === 'hero-awaken') {
            this.executeHeroAwaken(this.previewHeroId, hooks);
        } else if (id.indexOf('hero-upgrade-') === 0) {
            const heroId = id.slice('hero-upgrade-'.length) as HeroId;
            this.executeHeroUpgrade(heroId, hooks);
        } else if (id.indexOf('hero-awaken-') === 0) {
            const heroId = id.slice('hero-awaken-'.length) as HeroId;
            this.executeHeroAwaken(heroId, hooks);
        } else if (id.indexOf('select-hero-') === 0) {
            const heroId = id.slice('select-hero-'.length) as HeroId;
            this.previewHeroId = heroId;
            this.executeHeroPrimary(heroId, hooks);
        } else if (id.indexOf('preview-weapon-') === 0) {
            const clickedId = id.slice('preview-weapon-'.length) as WeaponId;
            if (this.previewWeaponId !== clickedId) {
                this.previewWeaponId = clickedId;
                this.resetPreviewPose();
            }
            this.page = 'weapons';
            this.weaponDetailOpen = true;
            this.heroDetailOpen = false;
            this.settingsOpen = false;
            this.devDebugOpen = false;
            this.stagesOpen = false;
            this.archiveOpen = false;
            this.upgradeFx = null;
            this.resetConfirmPending = false;
        } else if (id === 'weapon-primary') {
            this.executeWeaponPrimary(this.previewWeaponId, hooks);
        } else if (id === 'weapon-upgrade') {
            this.executeWeaponUpgrade(this.previewWeaponId, hooks);
        } else if (id === 'weapon-awaken') {
            this.executeWeaponAwaken(this.previewWeaponId, hooks);
        } else if (id === 'back-lobby' || id === 'help-close' || id === 'result-home') {
            this.page = 'lobby';
            this.tutorialResult = null;
            this.settingsOpen = false;
            this.devDebugOpen = false;
            this.stagesOpen = false;
            this.archiveOpen = false;
            this.upgradeFx = null;
            this.resetConfirmPending = false;
        } else if (id === 'start-flow' || id === 'result-retry') {
            if (id === 'result-retry' && this.lastSettlement?.isDailyChallenge) {
                const check = this.meta.canStartDailyChallenge();
                if (check.ok && hooks.onStartDailyChallenge) {
                    hooks.onStartDailyChallenge();
                    return true;
                }
                if (!check.ok) {
                    this.showToast('今日每日挑战次数已用完，已切回主线出战');
                }
            }
            if (this.metaGuideStep === 'start-stage1') {
                this.meta.completeTutorialGuide();
                this.metaGuideStep = null;
            }
            this.tutorialResult = null;
            this.blessingOffer = this.meta.rollOffer();
            this.page = 'blessing';
            this.upgradeFx = null;
        } else if (id === 'reroll-blessing') {
            const res = this.meta.rerollBlessings();
            if (res.ok && res.offer) this.blessingOffer = res.offer;
            this.showToast(res.message);
        } else if (id === 'skip-blessing') {
            this.meta.markTutorialTipSeen('blessing_intro');
            hooks.onStartRun?.(null);
            return true;
        } else if (id.indexOf('pick-blessing-') === 0) {
            const idx = Number(id.slice('pick-blessing-'.length));
            const chosen = this.blessingOffer[idx];
            this.meta.markTutorialTipSeen('blessing_intro');
            hooks.onStartRun?.(chosen ? chosen.id : null);
            return true;
        } else if (id.indexOf('upgrade-talent-') === 0) {
            const tid = id.slice('upgrade-talent-'.length) as TalentId;
            const res = this.meta.upgradeTalent(tid);
            this.showToast(res.message);
            if (!res.ok) {
                hooks.onFeedback?.({ type: 'error' });
            } else if (this.metaGuideStep === 'talent-upgrade' && tid === 'squad_start') {
                this.metaGuideStep = 'go-lobby';
                this.showToast('强化成功！以后每局开局 +1 伙伴');
            }
        } else if (id.indexOf('awaken-talent-') === 0) {
            const tid = id.slice('awaken-talent-'.length) as TalentId;
            const res = this.meta.awakenTalent(tid);
            this.showToast(res.message);
            if (res.ok) {
                hooks.onFeedback?.({ type: 'talent-awaken', talentId: tid, awakenLevel: getTalentAwakenLevel(res.state, tid) });
            } else {
                hooks.onFeedback?.({ type: 'error' });
            }
        } else if (id === 'respec-talents') {
            this.showToast(this.meta.respecTalents().message);
        } else if (id.indexOf('weapon-primary-') === 0) {
            const key = id.slice('weapon-primary-'.length) as WeaponId;
            this.executeWeaponPrimary(key, hooks);
        } else if (id.indexOf('weapon-upgrade-') === 0) {
            const key = id.slice('weapon-upgrade-'.length);
            this.executeWeaponUpgrade(key, hooks);
        } else if (id.indexOf('weapon-awaken-') === 0) {
            const key = id.slice('weapon-awaken-'.length);
            this.executeWeaponAwaken(key, hooks);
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
            this.archivePage = 0;
        } else if (id === 'archive-tab-bless') {
            this.archiveTab = 'bless';
            this.archivePage = 0;
        } else if (id === 'archive-page-prev') {
            this.archivePage = Math.max(0, this.archivePage - 1);
        } else if (id === 'archive-page-next') {
            this.archivePage = Math.min(1, this.archivePage + 1);
        } else if (id.indexOf('claim-milestone-') === 0) {
            const needCount = Number(id.slice('claim-milestone-'.length));
            const res = this.meta.claimAchievementMilestone(needCount);
            this.showToast(res.message);
            if (!res.ok) hooks.onFeedback?.({ type: 'error' });
        } else if (id.indexOf('unlock-blessing-') === 0) {
            this.showToast(this.meta.unlockBlessing(id.slice('unlock-blessing-'.length) as BlessingId).message);
        } else if (id === 'quick-upgrade' || id === 'result-upgrade') {
            const target = computeNextGoalHint(this.meta.getState()).targetPage;
            this.upgradeFx = null;
            this.settingsOpen = false;
            this.devDebugOpen = false;
            this.stagesOpen = false;
            this.archiveOpen = false;
            if (target === 'talents') {
                this.page = 'heroes';
                this.heroTab = 'talents';
            } else if (target === 'heroes') {
                this.page = 'heroes';
                this.heroTab = 'roster';
                this.heroDetailOpen = true;
                this.weaponDetailOpen = false;
                const save = this.meta.getState();
                const unlockable = HERO_DEFS.find(h => !isHeroUnlocked(save, h.id) && save.visaCores >= h.unlockVisa);
                this.previewHeroId = unlockable ? unlockable.id : save.selectedHero;
                this.resetPreviewPose();
            } else if (target === 'weapons') {
                this.page = 'weapons';
                this.weaponDetailOpen = true;
                this.heroDetailOpen = false;
                this.previewWeaponId = this.meta.getState().selectedWeapon;
                this.resetPreviewPose();
            } else if (target === 'stages') {
                this.page = 'lobby';
                this.stagesOpen = true;
                this.stagePage = Math.floor((this.meta.getState().selectedStage - 1) / STAGES_PER_CHAPTER);
            } else if (target === 'archive') {
                this.page = 'lobby';
                this.archiveOpen = true;
                this.archivePage = 0;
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
                this.tutorialResult = null;
                this.metaGuideStep = null;
                this.syncFromSave();
                this.showToast(res.message);
            }
        }
        return false;
    }
}
