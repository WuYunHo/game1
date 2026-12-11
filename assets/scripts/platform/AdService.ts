/**
 * Platform-agnostic WeChat IAA (Rewarded Video + Safe-Edge 1x1 CustomAd),
 * compliant non-incentivized share card, sidebar/recent launch detection,
 * and telemetry (`wx.reportEvent`) service.
 *
 * Zero `cc` imports so it runs identically in Cocos Creator / WeChat Mini Game,
 * browser Canvas preview (`npm run preview`), and Node tests.
 */
import { formatDailyDateKey } from '../ui/combat/LeaderboardUi';
import {
    resolveDefaultStorageAdapter,
    type MetaStorageAdapter,
} from '../meta/MetaProgressService';

export const AD_STATE_STORAGE_KEY = 'deepsea_iaa_state_v1';

export type RewardedAdSlot =
    | 'revive'
    | 'result_double'
    | 'blessing_all'
    | 'weapon_trial';

export type CustomAdScene = 'lobby' | 'results' | 'hidden';

export type WeChatAdUnitConfig = {
    /** 微信流量主激励视频广告位 ID（开通流量主后填入） */
    rewardedVideo: string;
    /** 大厅右边缘 1x1 原生模板格子广告位 ID（可选，留空则不展示） */
    customLobby: string;
    /** 结算页右边缘 1x1 原生模板格子广告位 ID（可选，留空则不展示） */
    customResults: string;
};

/**
 * 默认广告位配置：留空时自动隐藏全部广告入口（含复活/双倍/全选祝福/武器试用及格子广告）；
 * 开通微信小游戏流量主后，将控制台分配的 adunit-xxx 填到此处即可自动启用上线。
 */
export const DEFAULT_WECHAT_AD_UNITS: Readonly<WeChatAdUnitConfig> = Object.freeze({
    rewardedVideo: '',
    customLobby: '',
    customResults: '',
});

export const AD_GLOBAL_DAILY_RV_CAP = 8;

export const AD_SLOT_DAILY_CAPS: Readonly<Record<RewardedAdSlot, number>> = Object.freeze({
    revive: 3,
    result_double: 3,
    blessing_all: 2,
    weapon_trial: 2,
});

/** WeChat revisit scenes eligible for daily +120 rice airdrop (最近使用 / 我的小程序 / 侧边栏 / 桌面快捷方式). */
export const SIDEBAR_REVISIT_SCENES: ReadonlySet<number> = new Set([
    1001, // 发现栏小程序主入口 / 最近使用
    1023, // 安卓系统桌面图标
    1089, // 微信聊天主界面下拉「最近使用」
    1104, // 我的小程序
    1131, // 浮窗打开
    1223, // 安卓桌面快捷方式 / 小游戏中心复访
]);

export type DailyAdCounters = {
    dateKey: string;
    totalRv: number;
    slots: Record<RewardedAdSlot, number>;
};

export type RewardedAdResult = {
    rewarded: boolean;
    slot: RewardedAdSlot;
    simulated?: boolean;
    cancelled?: boolean;
    capReached?: boolean;
    unconfigured?: boolean;
    reason: string;
    remainingSlot: number;
    remainingTotal: number;
};

export type LaunchEntryContext = {
    scene: number;
    fromSidebarRevisit: boolean;
    challengerDailyDate: string | null;
    challengerScore: number | null;
};

export type ShareBattleReportInput = {
    mode: 'stage' | 'daily';
    stage: number;
    score: number;
    peakUnits: number;
    won: boolean;
    dateKey?: string;
};

export type TelemetryEventRecord = {
    eventId: string;
    data: Record<string, string | number | boolean>;
    atMs: number;
};

type WxRewardedVideoAdLike = {
    load: () => Promise<unknown>;
    show: () => Promise<unknown>;
    onClose?: (cb: (res?: { isEnded?: boolean }) => void) => void;
    offClose?: (cb: (res?: { isEnded?: boolean }) => void) => void;
    onError?: (cb: (err: unknown) => void) => void;
    offError?: (cb: (err: unknown) => void) => void;
};

type WxCustomAdLike = {
    show: () => Promise<unknown>;
    hide: () => Promise<unknown>;
    destroy?: () => void;
    onError?: (cb: (err: unknown) => void) => void;
};

type WxPlatformLike = {
    createRewardedVideoAd?: (opts: { adUnitId: string; multiton?: boolean }) => WxRewardedVideoAdLike;
    createCustomAd?: (opts: {
        adUnitId: string;
        adIntervals?: number;
        style: { left: number; top: number; width?: number; fixed?: boolean };
    }) => WxCustomAdLike;
    showShareMenu?: (opts: { withShareTicket?: boolean; menus?: string[] }) => void;
    onShareAppMessage?: (cb: () => { title: string; query?: string; imageUrl?: string }) => void;
    shareAppMessage?: (opts: { title: string; query?: string; imageUrl?: string }) => void;
    getLaunchOptionsSync?: () => { scene?: number; query?: Record<string, string> };
    onShow?: (cb: (res?: { scene?: number; query?: Record<string, string> }) => void) => void;
    reportEvent?: (eventId: string, data?: Record<string, string | number>) => void;
    getWindowInfo?: () => { windowWidth?: number; windowHeight?: number };
    getSystemInfoSync?: () => { windowWidth?: number; windowHeight?: number };
};

export type AdServiceOptions = {
    storage?: MetaStorageAdapter;
    adUnits?: Partial<WeChatAdUnitConfig>;
    nowFn?: () => number;
    /** Optional override for non-WeChat preview or automated tests. */
    previewAdHandler?: (slot: RewardedAdSlot) => Promise<boolean> | boolean;
};

function createEmptyCounters(dateKey: string): DailyAdCounters {
    return {
        dateKey,
        totalRv: 0,
        slots: {
            revive: 0,
            result_double: 0,
            blessing_all: 0,
            weapon_trial: 0,
        },
    };
}

function clampNonNegInt(v: unknown): number {
    return typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.floor(v)) : 0;
}

export class AdService {
    private readonly storage: MetaStorageAdapter;
    private readonly nowFn: () => number;
    private adUnits: WeChatAdUnitConfig;
    private counters: DailyAdCounters;
    private rewardedAd: WxRewardedVideoAdLike | null = null;
    private rewardedAdUnitId = '';
    private customAds: Partial<Record<'lobby' | 'results', WxCustomAdLike>> = {};
    private activeCustomScene: CustomAdScene = 'hidden';
    private showingRv = false;
    private lastRvActionAtMs = 0;
    private shareInitialized = false;
    private launchContext: LaunchEntryContext = {
        scene: 0,
        fromSidebarRevisit: false,
        challengerDailyDate: null,
        challengerScore: null,
    };
    private previewAdHandler?: (slot: RewardedAdSlot) => Promise<boolean> | boolean;
    private readonly recentEvents: TelemetryEventRecord[] = [];

    constructor(opts: AdServiceOptions = {}) {
        this.storage = opts.storage ?? resolveDefaultStorageAdapter();
        this.nowFn = opts.nowFn ?? (() => Date.now());
        this.adUnits = {
            ...DEFAULT_WECHAT_AD_UNITS,
            ...(opts.adUnits ?? {}),
        };
        this.previewAdHandler = opts.previewAdHandler;
        this.counters = this.loadCounters();
        this.refreshLaunchContext();
    }

    private wx(): WxPlatformLike | null {
        return (globalThis as unknown as { wx?: WxPlatformLike }).wx ?? null;
    }

    isWechatEnv(): boolean {
        const w = this.wx();
        return Boolean(w && (w.createRewardedVideoAd || w.getLaunchOptionsSync || w.shareAppMessage));
    }

    setAdUnitIds(partial: Partial<WeChatAdUnitConfig>) {
        this.adUnits = { ...this.adUnits, ...partial };
        if (partial.rewardedVideo !== undefined && partial.rewardedVideo !== this.rewardedAdUnitId) {
            this.rewardedAd = null;
            this.rewardedAdUnitId = '';
        }
    }

    getAdUnitIds(): Readonly<WeChatAdUnitConfig> {
        return this.adUnits;
    }

    /** Whether a non-empty WeChat rewarded video adUnitId is configured. */
    hasRewardedAdUnit(): boolean {
        return this.adUnits.rewardedVideo.trim().length > 0;
    }

    /**
     * Whether rewarded video entry points should be displayed in UI and enabled in-run.
     * Returns false whenever `rewardedVideo` adUnitId is empty so unconfigured builds
     * automatically hide all ad buttons until 流量主 adUnitId is filled in.
     */
    isRewardedVideoAvailable(): boolean {
        return this.hasRewardedAdUnit();
    }

    setPreviewAdHandler(handler?: (slot: RewardedAdSlot) => Promise<boolean> | boolean) {
        this.previewAdHandler = handler;
    }

    private todayKey(): string {
        return formatDailyDateKey(new Date(this.nowFn()));
    }

    private ensureTodayCounters(): DailyAdCounters {
        const key = this.todayKey();
        if (this.counters.dateKey !== key) {
            this.counters = createEmptyCounters(key);
            this.saveCounters();
        }
        return this.counters;
    }

    private loadCounters(): DailyAdCounters {
        const key = this.todayKey();
        try {
            const raw = this.storage.getItem(AD_STATE_STORAGE_KEY);
            if (!raw) return createEmptyCounters(key);
            const parsed = JSON.parse(raw) as Partial<DailyAdCounters>;
            if (!parsed || parsed.dateKey !== key) return createEmptyCounters(key);
            const rawSlots = (parsed.slots && typeof parsed.slots === 'object')
                ? parsed.slots as Partial<Record<RewardedAdSlot, unknown>>
                : {};
            return {
                dateKey: key,
                totalRv: clampNonNegInt(parsed.totalRv),
                slots: {
                    revive: clampNonNegInt(rawSlots.revive),
                    result_double: clampNonNegInt(rawSlots.result_double),
                    blessing_all: clampNonNegInt(rawSlots.blessing_all),
                    weapon_trial: clampNonNegInt(rawSlots.weapon_trial),
                },
            };
        } catch {
            return createEmptyCounters(key);
        }
    }

    private saveCounters() {
        try {
            this.storage.setItem(AD_STATE_STORAGE_KEY, JSON.stringify(this.counters));
        } catch {
            /* ignore storage quota failures */
        }
    }

    resetCounters() {
        this.counters = createEmptyCounters(this.todayKey());
        this.saveCounters();
    }

    getRemainingForSlot(slot: RewardedAdSlot): { slotRemaining: number; totalRemaining: number } {
        const c = this.ensureTodayCounters();
        const slotCap = AD_SLOT_DAILY_CAPS[slot];
        const slotRemaining = Math.max(0, slotCap - (c.slots[slot] ?? 0));
        const totalRemaining = Math.max(0, AD_GLOBAL_DAILY_RV_CAP - c.totalRv);
        return {
            slotRemaining: Math.min(slotRemaining, totalRemaining),
            totalRemaining,
        };
    }

    canShowRewarded(slot: RewardedAdSlot): { ok: boolean; unconfigured?: boolean; reason?: string; remainingSlot: number; remainingTotal: number } {
        if (!this.isRewardedVideoAvailable()) {
            return { ok: false, unconfigured: true, reason: '暂未开启视频功能', remainingSlot: 0, remainingTotal: 0 };
        }
        const { slotRemaining, totalRemaining } = this.getRemainingForSlot(slot);
        if (this.showingRv) {
            return { ok: false, reason: '广告正在加载中，请稍候', remainingSlot: slotRemaining, remainingTotal: totalRemaining };
        }
        if (totalRemaining <= 0) {
            return { ok: false, reason: `今日激励次数已达上限 (${AD_GLOBAL_DAILY_RV_CAP}/${AD_GLOBAL_DAILY_RV_CAP})`, remainingSlot: 0, remainingTotal: 0 };
        }
        if (slotRemaining <= 0) {
            return { ok: false, reason: '该项今日视频次数已用完，明日 0 点刷新', remainingSlot: 0, remainingTotal: totalRemaining };
        }
        return { ok: true, remainingSlot: slotRemaining, remainingTotal: totalRemaining };
    }

    private recordRvGrant(slot: RewardedAdSlot) {
        const c = this.ensureTodayCounters();
        c.totalRv += 1;
        c.slots[slot] = (c.slots[slot] ?? 0) + 1;
        this.saveCounters();
    }

    async showRewardedVideo(slot: RewardedAdSlot): Promise<RewardedAdResult> {
        const check = this.canShowRewarded(slot);
        if (check.unconfigured) {
            return {
                rewarded: false,
                slot,
                unconfigured: true,
                reason: check.reason || '暂未开启视频功能',
                remainingSlot: 0,
                remainingTotal: 0,
            };
        }
        this.trackEvent('ad_show_opportunity', { slot, ok: check.ok ? 1 : 0 });
        if (!check.ok) {
            return {
                rewarded: false,
                slot,
                capReached: check.remainingSlot <= 0 || check.remainingTotal <= 0,
                reason: check.reason || '暂不可观看视频',
                remainingSlot: check.remainingSlot,
                remainingTotal: check.remainingTotal,
            };
        }

        const now = this.nowFn();
        if (now - this.lastRvActionAtMs < 400) {
            return {
                rewarded: false,
                slot,
                reason: '点击过快，请稍候',
                remainingSlot: check.remainingSlot,
                remainingTotal: check.remainingTotal,
            };
        }
        this.lastRvActionAtMs = now;
        this.showingRv = true;
        this.trackEvent('ad_click', { slot });

        try {
            const wx = this.wx();
            if (wx?.createRewardedVideoAd) {
                const unitId = this.adUnits.rewardedVideo.trim();
                if (!unitId) {
                    return {
                        rewarded: false,
                        slot,
                        unconfigured: true,
                        reason: '暂未开启视频功能',
                        remainingSlot: 0,
                        remainingTotal: 0,
                    };
                }
                const completed = await this.playWechatRewarded(wx, unitId);
                if (!completed.ok) {
                    this.trackEvent('ad_cancel', { slot, reason: completed.reason });
                    return {
                        rewarded: false,
                        slot,
                        cancelled: completed.cancelled,
                        reason: completed.reason,
                        remainingSlot: check.remainingSlot,
                        remainingTotal: check.remainingTotal,
                    };
                }
                this.recordRvGrant(slot);
                const after = this.getRemainingForSlot(slot);
                this.trackEvent('ad_complete', { slot });
                this.trackEvent('ad_reward_granted', { slot, total_rv: this.counters.totalRv });
                return {
                    rewarded: true,
                    slot,
                    reason: '观看完成，奖励已发放',
                    remainingSlot: after.slotRemaining,
                    remainingTotal: after.totalRemaining,
                };
            }

            // Local browser preview / Node test simulation path
            const simEnded = this.previewAdHandler
                ? Boolean(await this.previewAdHandler(slot))
                : true;
            if (!simEnded) {
                this.trackEvent('ad_cancel', { slot, simulated: 1 });
                return {
                    rewarded: false,
                    slot,
                    simulated: true,
                    cancelled: true,
                    reason: '未完整观看视频，未发放奖励',
                    remainingSlot: check.remainingSlot,
                    remainingTotal: check.remainingTotal,
                };
            }
            this.recordRvGrant(slot);
            const after = this.getRemainingForSlot(slot);
            this.trackEvent('ad_complete', { slot, simulated: 1 });
            this.trackEvent('ad_reward_granted', { slot, total_rv: this.counters.totalRv, simulated: 1 });
            return {
                rewarded: true,
                slot,
                simulated: true,
                reason: '预览模式：已模拟完播激励视频',
                remainingSlot: after.slotRemaining,
                remainingTotal: after.totalRemaining,
            };
        } finally {
            this.showingRv = false;
        }
    }

    private playWechatRewarded(
        wx: WxPlatformLike,
        unitId: string,
    ): Promise<{ ok: boolean; cancelled?: boolean; reason: string }> {
        if (!this.rewardedAd || this.rewardedAdUnitId !== unitId) {
            this.rewardedAd = wx.createRewardedVideoAd!({ adUnitId: unitId });
            this.rewardedAdUnitId = unitId;
        }
        const ad = this.rewardedAd;
        return new Promise((resolve) => {
            let settled = false;
            const cleanup = () => {
                ad.offClose?.(onClose);
                ad.offError?.(onError);
            };
            const finish = (res: { ok: boolean; cancelled?: boolean; reason: string }) => {
                if (settled) return;
                settled = true;
                cleanup();
                resolve(res);
            };
            const onClose = (res?: { isEnded?: boolean }) => {
                if (!res || res.isEnded) {
                    finish({ ok: true, reason: '完播成功' });
                } else {
                    finish({ ok: false, cancelled: true, reason: '需完整观看视频才可领取奖励' });
                }
            };
            const onError = () => {
                finish({ ok: false, reason: '视频广告拉取失败，请稍后重试' });
            };
            ad.onClose?.(onClose);
            ad.onError?.(onError);

            ad.show().catch(() => {
                ad.load()
                    .then(() => ad.show())
                    .catch(() => finish({ ok: false, reason: '暂无可播放视频，请稍后再试' }));
            });
        });
    }

    /**
     * Safe-edge 1x1 native template ad (CustomAd):
     * Positioned strictly at right safe margin (design x=656, y=310 lobby / y=272 results),
     * guaranteed hidden during combat, modals, leaderboard, or lobby drawer expansion.
     */
    syncCustomAd(scene: CustomAdScene) {
        if (scene === this.activeCustomScene) return;
        this.activeCustomScene = scene;
        const wx = this.wx();
        if (!wx?.createCustomAd) return;

        for (const key of ['lobby', 'results'] as const) {
            if (key !== scene && this.customAds[key]) {
                try { void this.customAds[key]!.hide(); } catch { /* ignore */ }
            }
        }
        if (scene === 'hidden') return;

        const unitId = scene === 'lobby' ? this.adUnits.customLobby.trim() : this.adUnits.customResults.trim();
        if (!unitId) return;

        let ad = this.customAds[scene];
        if (!ad) {
            const win = this.getWechatWindowSize(wx);
            const scale = win.width / 720;
            const designY = scene === 'lobby' ? 310 : 272;
            const adSize = Math.round(72 * scale);
            const left = Math.max(0, Math.round(win.width - adSize - 8 * scale));
            const top = Math.max(40, Math.round(designY * scale));
            try {
                ad = wx.createCustomAd({
                    adUnitId: unitId,
                    adIntervals: 30,
                    style: { left, top, width: adSize, fixed: true },
                });
                ad.onError?.(() => { /* silently skip if fill unavailable */ });
                this.customAds[scene] = ad;
            } catch {
                return;
            }
        }
        try {
            void ad.show();
            this.trackEvent('custom_ad_show', { scene });
        } catch {
            /* ignore */
        }
    }

    private getWechatWindowSize(wx: WxPlatformLike): { width: number; height: number } {
        try {
            const info = typeof wx.getWindowInfo === 'function'
                ? wx.getWindowInfo()
                : typeof wx.getSystemInfoSync === 'function'
                    ? wx.getSystemInfoSync()
                    : null;
            const width = Number(info?.windowWidth) || 375;
            const height = Number(info?.windowHeight) || 667;
            return { width, height };
        } catch {
            return { width: 375, height: 667 };
        }
    }

    /**
     * Initialize compliant WeChat share menu + passive share card + onShow listener.
     * Strictly non-incentivized (never grants currency or revive for sharing).
     */
    initWechatLifecycle(onRevisitUpdate?: (ctx: LaunchEntryContext) => void) {
        this.refreshLaunchContext();
        const wx = this.wx();
        if (!wx) return;
        if (!this.shareInitialized) {
            this.shareInitialized = true;
            try {
                wx.showShareMenu?.({
                    withShareTicket: false,
                    menus: ['shareAppMessage', 'shareTimeline'],
                });
            } catch { /* ignore */ }
            try {
                wx.onShareAppMessage?.(() => ({
                    title: '大肥鱼深海突围！射红门翻倍清屏，来比谁走得更远',
                    query: `mode=daily&seedDate=${this.todayKey()}`,
                }));
            } catch { /* ignore */ }
            try {
                wx.onShow?.((res) => {
                    this.applyLaunchOptions(res);
                    onRevisitUpdate?.(this.getLaunchContext());
                });
            } catch { /* ignore */ }
        }
        this.trackEvent('session_start', {
            scene: this.launchContext.scene,
            revisit: this.launchContext.fromSidebarRevisit ? 1 : 0,
        });
    }

    refreshLaunchContext(): LaunchEntryContext {
        const wx = this.wx();
        if (wx?.getLaunchOptionsSync) {
            try {
                this.applyLaunchOptions(wx.getLaunchOptionsSync());
            } catch { /* ignore */ }
        }
        return this.getLaunchContext();
    }

    private applyLaunchOptions(res?: { scene?: number; query?: Record<string, string> }) {
        if (!res) return;
        const scene = typeof res.scene === 'number' && Number.isFinite(res.scene) ? Math.floor(res.scene) : 0;
        const query = res.query && typeof res.query === 'object' ? res.query : {};
        const dateStr = typeof query.seedDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(query.seedDate)
            ? query.seedDate
            : null;
        const scoreNum = Number(query.challengerScore);
        const challengerScore = Number.isFinite(scoreNum) && scoreNum > 0 ? Math.floor(scoreNum) : null;

        this.launchContext = {
            scene: scene || this.launchContext.scene,
            fromSidebarRevisit: this.launchContext.fromSidebarRevisit || SIDEBAR_REVISIT_SCENES.has(scene),
            challengerDailyDate: dateStr ?? this.launchContext.challengerDailyDate,
            challengerScore: challengerScore ?? this.launchContext.challengerScore,
        };
    }

    /** Testing / preview helper to simulate entering from WeChat sidebar or recent list. */
    setSidebarRevisitForPreview(enabled: boolean) {
        this.launchContext = {
            ...this.launchContext,
            scene: enabled ? 1089 : 0,
            fromSidebarRevisit: enabled,
        };
    }

    getLaunchContext(): LaunchEntryContext {
        return { ...this.launchContext };
    }

    /**
     * Trigger compliant honor / daily同图 challenge card share.
     * Strictly zero direct reward to comply with WeChat anti-inducement policy.
     */
    shareBattleReport(input: ShareBattleReportInput): { shared: boolean; title: string; query: string } {
        const dateKey = input.dateKey ?? this.todayKey();
        const score = Math.max(0, Math.floor(input.score));
        const peak = Math.max(1, Math.floor(input.peakUnits));
        const title = input.mode === 'daily'
            ? `今日深海同图我打了 ${score} 分！最高 ${peak} 鱼清屏，敢同图单挑吗`
            : input.won
                ? `大肥鱼小队攻破第 ${input.stage} 关！最高 ${peak} 鱼狂扫全场`
                : `我在第 ${input.stage} 关险些突围（${score} 分），快来帮我报仇`;
        const query = input.mode === 'daily'
            ? `mode=daily&seedDate=${dateKey}&challengerScore=${score}`
            : `mode=stage&stage=${input.stage}&challengerScore=${score}`;

        this.trackEvent('share_challenge_card', {
            mode: input.mode,
            stage: input.stage,
            score,
            won: input.won ? 1 : 0,
        });

        const wx = this.wx();
        if (wx?.shareAppMessage) {
            try {
                wx.shareAppMessage({ title, query });
                return { shared: true, title, query };
            } catch {
                return { shared: false, title, query };
            }
        }
        return { shared: false, title, query };
    }

    trackEvent(eventId: string, data: Record<string, string | number | boolean> = {}) {
        const sanitized: Record<string, string | number> = {};
        for (const k of Object.keys(data)) {
            const v = data[k];
            sanitized[k] = typeof v === 'boolean' ? (v ? 1 : 0) : v;
        }
        this.recentEvents.push({
            eventId,
            data: { ...data },
            atMs: this.nowFn(),
        });
        if (this.recentEvents.length > 80) {
            this.recentEvents.shift();
        }
        try {
            this.wx()?.reportEvent?.(eventId, sanitized);
        } catch {
            /* ignore telemetry failure */
        }
    }

    getRecentEvents(): readonly TelemetryEventRecord[] {
        return this.recentEvents;
    }

    destroy() {
        this.syncCustomAd('hidden');
        for (const key of ['lobby', 'results'] as const) {
            try { this.customAds[key]?.destroy?.(); } catch { /* ignore */ }
            delete this.customAds[key];
        }
    }
}
