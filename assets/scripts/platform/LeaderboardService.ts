import { sys } from 'cc';
import { buildFallbackClearedBoard, type LeaderboardRowView } from '../ui/combat/LeaderboardUi';

export const WECHAT_GAME_APP_ID = 'wx6f85dd560abdb2c6';
export type LeaderboardRow = LeaderboardRowView;
type WxLike = {
    setUserCloudStorage?: (options: { KVDataList: Array<{ key: string; value: string }>; success?: () => void; fail?: (err: unknown) => void }) => void;
    getOpenDataContext?: () => { postMessage: (message: unknown) => void };
};

export class LeaderboardService {
    static readonly clearedKey = 'deepsea_cleared_stages';
    /** Legacy alias kept for compatibility. */
    static readonly scoreKey = LeaderboardService.clearedKey;

    private wx(): WxLike | null { return (globalThis as unknown as { wx?: WxLike }).wx ?? null; }

    private readLocalBest(): number {
        try { return Math.max(0, Math.floor(Number(sys.localStorage.getItem(LeaderboardService.clearedKey) ?? 0) || 0)); } catch { return 0; }
    }

    saveClearedStages(clearedCount: number): Promise<number> {
        const best = Math.max(this.readLocalBest(), Math.max(0, Math.floor(clearedCount)));
        try { sys.localStorage.setItem(LeaderboardService.clearedKey, String(best)); } catch { /* preview */ }
        const wx = this.wx();
        if (!wx?.setUserCloudStorage) return Promise.resolve(best);
        return new Promise<number>((resolve) => wx.setUserCloudStorage!({
            KVDataList: [{ key: LeaderboardService.clearedKey, value: String(best) }],
            success: () => resolve(best), fail: () => resolve(best),
        }));
    }

    /** Legacy alias forwarding to cleared-stages persistence. */
    saveScore(clearedCount: number): Promise<number> {
        return this.saveClearedStages(clearedCount);
    }

    requestFriendBoard(currentCleared?: number): Promise<LeaderboardRow[]> {
        const context = this.wx()?.getOpenDataContext?.();
        context?.postMessage({ type: 'leaderboard', key: LeaderboardService.clearedKey });
        const self = Math.max(this.readLocalBest(), Math.max(0, Math.floor(currentCleared ?? 0)));
        return Promise.resolve(buildFallbackClearedBoard(self));
    }
}
