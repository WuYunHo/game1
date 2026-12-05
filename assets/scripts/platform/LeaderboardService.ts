import { sys } from 'cc';
import {
    buildFallbackClearedBoard,
    buildFallbackDailyBoard,
    formatDailyDateKey,
    LB_UI,
    type LeaderboardRowView,
    type LeaderboardTab,
} from '../ui/combat/LeaderboardUi';

export const WECHAT_GAME_APP_ID = 'wx6f85dd560abdb2c6';
export type LeaderboardRow = LeaderboardRowView;

export type FriendBoardRequestOptions = {
    tab?: LeaderboardTab;
    page?: number;
    pageSize?: number;
    currentCleared?: number;
    currentDailyScore?: number;
    dateKey?: string;
};

type WxLike = {
    setUserCloudStorage?: (options: {
        KVDataList: Array<{ key: string; value: string }>;
        success?: () => void;
        fail?: (err: unknown) => void;
    }) => void;
    getOpenDataContext?: () => { postMessage: (message: unknown) => void };
};

export class LeaderboardService {
    static readonly clearedKey = 'deepsea_cleared_stages';
    static readonly dailyScoreKey = 'deepsea_daily_score';
    /** Legacy alias kept for compatibility. */
    static readonly scoreKey = LeaderboardService.clearedKey;

    private wx(): WxLike | null {
        return (globalThis as unknown as { wx?: WxLike }).wx ?? null;
    }

    isWechatEnv(): boolean {
        return Boolean(this.wx()?.getOpenDataContext);
    }

    readLocalBest(): number {
        try {
            return Math.max(0, Math.floor(Number(sys.localStorage.getItem(LeaderboardService.clearedKey) ?? 0) || 0));
        } catch {
            return 0;
        }
    }

    readLocalDailyBest(dateKey = formatDailyDateKey()): number {
        try {
            const raw = sys.localStorage.getItem(LeaderboardService.dailyScoreKey);
            if (!raw) return 0;
            const parsed = JSON.parse(raw) as { date?: unknown; score?: unknown };
            if (parsed && parsed.date === dateKey) {
                return Math.max(0, Math.floor(Number(parsed.score) || 0));
            }
            return 0;
        } catch {
            return 0;
        }
    }

    saveClearedStages(clearedCount: number): Promise<number> {
        const best = Math.max(this.readLocalBest(), Math.max(0, Math.floor(clearedCount)));
        try {
            sys.localStorage.setItem(LeaderboardService.clearedKey, String(best));
        } catch {
            /* preview */
        }
        return this.uploadKvList([{ key: LeaderboardService.clearedKey, value: String(best) }]).then(() => best);
    }

    saveDailyScore(score: number, dateKey = formatDailyDateKey()): Promise<number> {
        const best = Math.max(this.readLocalDailyBest(dateKey), Math.max(0, Math.floor(score)));
        const payload = JSON.stringify({ date: dateKey, score: best });
        try {
            sys.localStorage.setItem(LeaderboardService.dailyScoreKey, payload);
        } catch {
            /* preview */
        }
        return this.uploadKvList([{ key: LeaderboardService.dailyScoreKey, value: payload }]).then(() => best);
    }

    saveRunProgress(opts: {
        clearedStages?: number;
        dailyScore?: number;
        dateKey?: string;
    }): Promise<{ clearedStages: number; dailyScore: number }> {
        const dateKey = opts.dateKey ?? formatDailyDateKey();
        const kvList: Array<{ key: string; value: string }> = [];

        const bestCleared = opts.clearedStages != null
            ? Math.max(this.readLocalBest(), Math.max(0, Math.floor(opts.clearedStages)))
            : this.readLocalBest();
        if (opts.clearedStages != null) {
            try { sys.localStorage.setItem(LeaderboardService.clearedKey, String(bestCleared)); } catch { /* preview */ }
            kvList.push({ key: LeaderboardService.clearedKey, value: String(bestCleared) });
        }

        const bestDaily = opts.dailyScore != null
            ? Math.max(this.readLocalDailyBest(dateKey), Math.max(0, Math.floor(opts.dailyScore)))
            : this.readLocalDailyBest(dateKey);
        if (opts.dailyScore != null && bestDaily > 0) {
            const payload = JSON.stringify({ date: dateKey, score: bestDaily });
            try { sys.localStorage.setItem(LeaderboardService.dailyScoreKey, payload); } catch { /* preview */ }
            kvList.push({ key: LeaderboardService.dailyScoreKey, value: payload });
        }

        return this.uploadKvList(kvList).then(() => ({ clearedStages: bestCleared, dailyScore: bestDaily }));
    }

    /** Legacy alias forwarding to cleared-stages persistence. */
    saveScore(clearedCount: number): Promise<number> {
        return this.saveClearedStages(clearedCount);
    }

    requestFriendBoard(arg?: number | FriendBoardRequestOptions): Promise<LeaderboardRow[]> {
        const opts: FriendBoardRequestOptions = typeof arg === 'number'
            ? { currentCleared: arg }
            : (arg ?? {});
        const tab: LeaderboardTab = opts.tab ?? 'stages';
        const page = Math.max(0, Math.floor(opts.page ?? 0));
        const pageSize = Math.max(1, Math.floor(opts.pageSize ?? LB_UI.maxRows));
        const dateKey = opts.dateKey ?? formatDailyDateKey();
        const selfCleared = Math.max(this.readLocalBest(), Math.max(0, Math.floor(opts.currentCleared ?? 0)));
        const selfDaily = Math.max(this.readLocalDailyBest(dateKey), Math.max(0, Math.floor(opts.currentDailyScore ?? 0)));

        const context = this.wx()?.getOpenDataContext?.();
        context?.postMessage({
            type: 'leaderboard',
            tab,
            key: tab === 'daily' ? LeaderboardService.dailyScoreKey : LeaderboardService.clearedKey,
            clearedKey: LeaderboardService.clearedKey,
            dailyScoreKey: LeaderboardService.dailyScoreKey,
            page,
            pageSize,
            dateKey,
            selfCleared,
            selfDailyScore: selfDaily,
        });

        const rows = tab === 'daily'
            ? buildFallbackDailyBoard(selfDaily)
            : buildFallbackClearedBoard(selfCleared);
        return Promise.resolve(rows);
    }

    private uploadKvList(kvList: Array<{ key: string; value: string }>): Promise<void> {
        const wx = this.wx();
        if (!kvList.length || !wx?.setUserCloudStorage) return Promise.resolve();
        return new Promise<void>((resolve) => wx.setUserCloudStorage!({
            KVDataList: kvList,
            success: () => resolve(),
            fail: () => resolve(),
        }));
    }
}
