/**
 * Cross-runtime persistence wrapper for RogueliteMeta.
 * Works in Cocos / WeChat Mini Game, browser Canvas preview, and Node tests without importing `cc`.
 */
import {
    applyMetaDoubleRice,
    applyMetaFillVisaCharge,
    awakenMetaHero,
    awakenMetaTalent,
    awakenMetaWeapon,
    buildRunConfigFromMeta,
    canStartDailyChallenge,
    claimAchievementMilestone,
    claimMetaSidebarBonus,
    completeMetaTutorial,
    completeMetaTutorialGuide,
    createDefaultMetaSave,
    DEV_DEBUG_RICE_GRANT,
    DEV_DEBUG_VISA_GRANT,
    equipMetaWeapon,
    getArmoryDef,
    getBlessingDef,
    getDailyChallengeSpec,
    getHeroAwakenLevel,
    getHeroDef,
    getHeroLevel,
    getStageDef,
    getTalentAwakenLevel,
    getTalentDef,
    getWeaponAwakenLevel,
    getWeaponLevel,
    grantMetaDebugResources,
    markMetaTutorialTipSeen,
    respecMetaTalents,
    rollBlessingOffer,
    sanitizeMetaSave,
    selectMetaHero,
    selectMetaStage,
    setMetaSeedMode,
    settleMetaRun,
    SIDEBAR_DAILY_RICE_BONUS,
    spendRerollBlessing,
    toggleMetaAffix,
    unlockMetaBlessing,
    unlockMetaHero,
    unlockMetaStage,
    unlockMetaWeapon,
    upgradeMetaHero,
    upgradeMetaTalent,
    upgradeMetaWeapon,
    type AffixId,
    type BlessingDef,
    type BlessingId,
    type DailyChallengeSpec,
    type HeroId,
    type MetaActionResult,
    type MetaSave,
    type RunBuildOptions,
    type RunConfig,
    type RunSettlement,
    type RunSummaryInput,
    type SeedMode,
    type TalentId,
    type TutorialTipId,
    type WeaponId,
} from './index';

export const META_SAVE_KEY = 'deepsea_roguelite_meta_v1';

export type MetaStorageAdapter = {
    getItem: (key: string) => string | null;
    setItem: (key: string, value: string) => void;
    removeItem?: (key: string) => void;
};

export type MetaServiceActionFeedback = {
    ok: boolean;
    message: string;
    state: MetaSave;
};

type WxStorageLike = {
    getStorageSync?: (key: string) => unknown;
    setStorageSync?: (key: string, data: unknown) => void;
    removeStorageSync?: (key: string) => void;
};

export function createMemoryStorageAdapter(): MetaStorageAdapter {
    const store = new Map<string, string>();
    return {
        getItem: (key) => (store.has(key) ? store.get(key)! : null),
        setItem: (key, value) => { store.set(key, value); },
        removeItem: (key) => { store.delete(key); },
    };
}

export function resolveDefaultStorageAdapter(): MetaStorageAdapter {
    const g = globalThis as unknown as {
        wx?: WxStorageLike;
        localStorage?: {
            getItem?: (k: string) => string | null;
            setItem?: (k: string, v: string) => void;
            removeItem?: (k: string) => void;
        };
    };
    if (g.wx?.getStorageSync && g.wx?.setStorageSync) {
        const wx = g.wx;
        return {
            getItem: (key) => {
                try {
                    const v = wx.getStorageSync!(key);
                    return typeof v === 'string' && v.length > 0 ? v : null;
                } catch {
                    return null;
                }
            },
            setItem: (key, value) => {
                try { wx.setStorageSync!(key, value); } catch { /* ignore */ }
            },
            removeItem: (key) => {
                try { wx.removeStorageSync?.(key); } catch { /* ignore */ }
            },
        };
    }
    if (g.localStorage?.getItem && g.localStorage?.setItem) {
        const ls = g.localStorage;
        return {
            getItem: (key) => {
                try { return ls.getItem!(key); } catch { return null; }
            },
            setItem: (key, value) => {
                try { ls.setItem!(key, value); } catch { /* ignore */ }
            },
            removeItem: (key) => {
                try { ls.removeItem?.(key); } catch { /* ignore */ }
            },
        };
    }
    return createMemoryStorageAdapter();
}

export class MetaProgressService {
    private storage: MetaStorageAdapter;
    private state: MetaSave;

    constructor(storage: MetaStorageAdapter = resolveDefaultStorageAdapter()) {
        this.storage = storage;
        this.state = this.loadFromStorage();
    }

    getState(): MetaSave {
        return this.state;
    }

    reload(): MetaSave {
        this.state = this.loadFromStorage();
        return this.state;
    }

    reset(): MetaServiceActionFeedback {
        this.state = createDefaultMetaSave();
        this.saveToStorage();
        return { ok: true, message: '局外存档已重置', state: this.state };
    }

    private loadFromStorage(): MetaSave {
        try {
            const raw = this.storage.getItem(META_SAVE_KEY);
            if (!raw) return createDefaultMetaSave();
            const parsed = JSON.parse(raw) as unknown;
            return sanitizeMetaSave(parsed);
        } catch {
            return createDefaultMetaSave();
        }
    }

    private saveToStorage() {
        try {
            this.storage.setItem(META_SAVE_KEY, JSON.stringify(this.state));
        } catch {
            /* ignore storage quota failures */
        }
    }

    private commit(res: MetaActionResult, okMessage: string): MetaServiceActionFeedback {
        if (!res.ok) {
            return { ok: false, message: res.reason || '操作不可用', state: this.state };
        }
        this.state = res.save;
        this.saveToStorage();
        return { ok: true, message: okMessage, state: this.state };
    }

    unlockHero(id: HeroId): MetaServiceActionFeedback {
        const res = unlockMetaHero(this.state, id);
        const def = getHeroDef(id);
        return this.commit(res, `已解锁并上阵英雄：「${def.name}」（${def.skills.length}个专属技能）`);
    }

    selectHero(id: HeroId): MetaServiceActionFeedback {
        const res = selectMetaHero(this.state, id);
        const def = getHeroDef(id);
        return this.commit(res, `已上阵英雄：${def.name}（${def.role}）`);
    }

    upgradeHero(id: HeroId): MetaServiceActionFeedback {
        const res = upgradeMetaHero(this.state, id);
        const def = getHeroDef(id);
        return this.commit(res, `英雄「${def.name}」升级至 LV.${getHeroLevel(res.save, def.id)}（技能威力+12%）`);
    }

    awakenHero(id: HeroId): MetaServiceActionFeedback {
        const res = awakenMetaHero(this.state, id);
        const def = getHeroDef(id);
        const aw = getHeroAwakenLevel(res.save, def.id);
        return this.commit(res, `英雄「${def.name}」觉醒至 觉${aw}！获得${def.awakenShortTrait}，等级重置为 LV.1`);
    }

    upgradeTalent(id: TalentId): MetaServiceActionFeedback {
        const res = upgradeMetaTalent(this.state, id);
        const def = getTalentDef(id);
        return this.commit(res, `天赋「${def.name}」提升至 LV.${res.save.talents[id]}`);
    }

    awakenTalent(id: TalentId): MetaServiceActionFeedback {
        const res = awakenMetaTalent(this.state, id);
        const def = getTalentDef(id);
        const aw = getTalentAwakenLevel(res.save, def.id);
        return this.commit(res, `天赋「${def.name}」觉醒至 觉${aw}！${def.awakenShortDesc}，等级重置为 0`);
    }

    respecTalents(): MetaServiceActionFeedback {
        const res = respecMetaTalents(this.state);
        return this.commit(res, `已洗点，返还 ${res.refunded} 米饭（觉醒属性保留）`);
    }

    unlockWeapon(idOrTier: WeaponId | string | number): MetaServiceActionFeedback {
        const res = unlockMetaWeapon(this.state, idOrTier);
        const def = getArmoryDef(idOrTier);
        return this.commit(res, `已解锁并装备「${def.name}」（${def.role}）`);
    }

    equipWeapon(idOrTier: WeaponId | string | number): MetaServiceActionFeedback {
        const res = equipMetaWeapon(this.state, idOrTier);
        const def = getArmoryDef(idOrTier);
        return this.commit(res, `已上阵武器：「${def.name}」（${def.role}）`);
    }

    upgradeWeapon(idOrTier: WeaponId | string | number): MetaServiceActionFeedback {
        const res = upgradeMetaWeapon(this.state, idOrTier);
        const def = getArmoryDef(idOrTier);
        return this.commit(res, `「${def.name}」强化至 LV.${getWeaponLevel(res.save, def.id)}`);
    }

    awakenWeapon(idOrTier: WeaponId | string | number): MetaServiceActionFeedback {
        const res = awakenMetaWeapon(this.state, idOrTier);
        const def = getArmoryDef(idOrTier);
        const aw = getWeaponAwakenLevel(res.save, def.id);
        return this.commit(res, `「${def.name}」觉醒至 觉${aw}！永久伤害+28%/射速+5%/射程+0.3，等级重置为 LV.1`);
    }

    unlockStage(stageId: number): MetaServiceActionFeedback {
        const res = unlockMetaStage(this.state, stageId);
        const def = getStageDef(stageId);
        return this.commit(res, `已切换至「${def.fullTitle}」`);
    }

    selectStage(stageId: number): MetaServiceActionFeedback {
        const res = selectMetaStage(this.state, stageId);
        const def = getStageDef(stageId);
        return this.commit(res, `已选择「${def.fullTitle}」`);
    }

    toggleAffix(id: AffixId): MetaServiceActionFeedback {
        const res = toggleMetaAffix(this.state, id);
        const enabled = res.save.activeAffixes.indexOf(id) >= 0;
        return this.commit(res, enabled ? '已启用危险词条' : '已取消危险词条');
    }

    setSeedMode(mode: SeedMode): MetaServiceActionFeedback {
        const res = setMetaSeedMode(this.state, mode);
        return this.commit(res, mode === 'daily' ? '已切换为每日挑战种子' : '已切换为每局随机种子');
    }

    unlockBlessing(id: BlessingId): MetaServiceActionFeedback {
        const res = unlockMetaBlessing(this.state, id);
        const name = getBlessingDef(id)?.name ?? id;
        return this.commit(res, `已解锁稀有祝福「${name}」`);
    }

    claimAchievementMilestone(needCount: number): MetaServiceActionFeedback {
        const res = claimAchievementMilestone(this.state, needCount);
        return this.commit(res, `已领取 ${needCount} 项成就阶段奖励！`);
    }

    rollOffer(rng?: () => number): BlessingDef[] {
        return rollBlessingOffer(this.state, rng);
    }

    rerollBlessings(rng?: () => number): MetaServiceActionFeedback & { offer: BlessingDef[] | null } {
        const res = spendRerollBlessing(this.state);
        if (!res.ok) {
            return { ok: false, message: res.reason || '米饭不足', state: this.state, offer: null };
        }
        this.state = res.save;
        this.saveToStorage();
        return {
            ok: true,
            message: '已刷新战前祝福',
            state: this.state,
            offer: rollBlessingOffer(this.state, rng),
        };
    }

    getDailyChallengeSpec(nowMs?: number): DailyChallengeSpec {
        return getDailyChallengeSpec(this.state, nowMs);
    }

    canStartDailyChallenge(nowMs?: number): { ok: boolean; reason?: string; spec: DailyChallengeSpec } {
        return canStartDailyChallenge(this.state, nowMs);
    }

    buildRunConfig(blessingId: BlessingId | null, nowMs?: number, opts?: RunBuildOptions): RunConfig {
        return buildRunConfigFromMeta(this.state, blessingId, nowMs, opts);
    }

    recordRun(summary: RunSummaryInput): RunSettlement {
        const { nextSave, settlement } = settleMetaRun(this.state, summary);
        this.state = nextSave;
        this.saveToStorage();
        return settlement;
    }

    applyDoubleRice(bonusRice: number): MetaServiceActionFeedback {
        const granted = Math.max(0, Math.floor(bonusRice));
        const res = applyMetaDoubleRice(this.state, granted);
        return this.commit(res, `视频奖励已到账：额外获得 +${granted} 米饭！`);
    }

    applyFillVisaCharge(): MetaServiceActionFeedback {
        const res = applyMetaFillVisaCharge(this.state);
        return this.commit(res, '保底充能已补满！立即获得 +1 VISA核心！');
    }

    claimSidebarBonus(nowMs?: number): MetaServiceActionFeedback {
        const res = claimMetaSidebarBonus(this.state, nowMs);
        return this.commit(res, `复访空投已领取：+${SIDEBAR_DAILY_RICE_BONUS} 米饭！`);
    }

    completeTutorial(opts: { skipped?: boolean; grantReward?: boolean } = {}): { state: MetaSave; rewardRice: number } {
        const res = completeMetaTutorial(this.state, opts);
        this.state = res.save;
        this.saveToStorage();
        return { state: this.state, rewardRice: res.rewardRice };
    }

    completeTutorialGuide(): MetaSave {
        const next = completeMetaTutorialGuide(this.state);
        if (next !== this.state) {
            this.state = next;
            this.saveToStorage();
        }
        return this.state;
    }

    markTutorialTipSeen(tipId: TutorialTipId): MetaSave {
        const next = markMetaTutorialTipSeen(this.state, tipId);
        if (next !== this.state) {
            this.state = next;
            this.saveToStorage();
        }
        return this.state;
    }

    grantDebugRice(amount = DEV_DEBUG_RICE_GRANT): MetaServiceActionFeedback {
        const granted = Math.max(0, Math.floor(amount));
        const res = grantMetaDebugResources(this.state, { rice: granted });
        return this.commit(res, `开发者调试：已获得 ${granted} 米饭`);
    }

    grantDebugVisaCores(amount = DEV_DEBUG_VISA_GRANT): MetaServiceActionFeedback {
        const granted = Math.max(0, Math.floor(amount));
        const res = grantMetaDebugResources(this.state, { visaCores: granted });
        return this.commit(res, `开发者调试：已获得 ${granted} 核心`);
    }
}
