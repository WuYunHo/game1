/**
 * Shared WeChat friend-board layout & view helpers (My Heroes / Soul Knight chrome).
 * Used by ZombieGate presentation, preview, and mirrored in openDataContext.
 */
import { getSafeAreaInsets, type SafeAreaInsets } from '../SafeArea';

export type LeaderboardTab = 'stages' | 'daily';

export type LeaderboardRowView = {
    name: string;
    /** Primary sortable metric (cleared stages for 'stages' tab, daily score for 'daily' tab). */
    score: number;
    clearedStages?: number;
    dailyScore?: number;
    self?: boolean;
    avatarColor?: string;
    badge?: string;
};

export type LeaderboardSelfSummary = {
    rank: number | null;
    total: number;
    row: LeaderboardRowView;
    nextTarget: { name: string; delta: number } | null;
};

export type LeaderboardPageSlice = {
    rows: LeaderboardRowView[];
    page: number;
    totalPages: number;
    startRank: number;
    selfSummary: LeaderboardSelfSummary;
};

export type LeaderboardHitBox = {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    cx: number;
    cy: number;
    w: number;
    h: number;
};

export function formatDailyDateKey(date = new Date()): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}${m}${d}`;
}

export function formatDailyDateLabel(dateKey = formatDailyDateKey()): string {
    if (dateKey.length === 8) return `${dateKey.slice(4, 6)}-${dateKey.slice(6, 8)}`;
    return dateKey;
}

export function formatCompactNumber(value: number): string {
    const n = Math.max(0, Math.floor(Number(value) || 0));
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export function rowMetricValue(row: LeaderboardRowView, tab: LeaderboardTab = 'stages'): number {
    if (tab === 'daily') return Math.max(0, Math.floor(row.dailyScore ?? row.score ?? 0));
    return Math.max(0, Math.floor(row.clearedStages ?? row.score ?? 0));
}

export function formatClearedStagesLabel(row: LeaderboardRowView): string {
    const count = rowMetricValue(row, 'stages');
    return `${count} 关`;
}

export function formatDailyScoreLabel(row: LeaderboardRowView): string {
    const score = rowMetricValue(row, 'daily');
    return `${formatCompactNumber(score)} 分`;
}

export function formatLeaderboardMetric(row: LeaderboardRowView, tab: LeaderboardTab = 'stages'): string {
    return tab === 'daily' ? formatDailyScoreLabel(row) : formatClearedStagesLabel(row);
}

export function formatSelfHint(summary: LeaderboardSelfSummary, tab: LeaderboardTab): string {
    const metric = rowMetricValue(summary.row, tab);
    if (metric <= 0) {
        return tab === 'stages' ? '通关第 1 关即可上榜' : '完成任意一局即可上榜';
    }
    if (summary.rank === 1) {
        return tab === 'stages' ? '已登顶好友通关榜！' : '已登顶今日积分榜！';
    }
    if (summary.nextTarget) {
        const deltaText = tab === 'stages'
            ? `${summary.nextTarget.delta} 关`
            : `${formatCompactNumber(summary.nextTarget.delta)} 分`;
        return `距「${summary.nextTarget.name}」还差 ${deltaText}`;
    }
    return '继续冲刺更高名次';
}

const FALLBACK_STAGE_RIVALS: ReadonlyArray<{ name: string; offset: number; min: number; color: string }> = Object.freeze([
    { name: '深渊鲨王', offset: 6, min: 12, color: '#f0b238' },
    { name: '珊瑚船长', offset: 4, min: 9, color: '#3ed4f0' },
    { name: '蓝鳍', offset: 2, min: 6, color: '#4da6ff' },
    { name: '银鳞龙卫', offset: 1, min: 4, color: '#c7a6ff' },
    { name: '鼠船长', offset: -1, min: 3, color: '#ff8a5c' },
    { name: '海渊行者', offset: -2, min: 2, color: '#69f2a8' },
    { name: '浅礁新兵', offset: -4, min: 1, color: '#9eb2cc' },
]);

const FALLBACK_DAILY_RIVALS: ReadonlyArray<{ name: string; offset: number; min: number; color: string }> = Object.freeze([
    { name: '深渊鲨王', offset: 1450, min: 3850, color: '#f0b238' },
    { name: '珊瑚船长', offset: 920, min: 3120, color: '#3ed4f0' },
    { name: '蓝鳍', offset: 480, min: 2460, color: '#4da6ff' },
    { name: '银鳞龙卫', offset: 180, min: 1840, color: '#c7a6ff' },
    { name: '鼠船长', offset: -220, min: 1280, color: '#ff8a5c' },
    { name: '海渊行者', offset: -540, min: 760, color: '#69f2a8' },
    { name: '浅礁新兵', offset: -860, min: 320, color: '#9eb2cc' },
]);

export function buildFallbackClearedBoard(selfCleared: number): LeaderboardRowView[] {
    const self = Math.max(0, Math.floor(selfCleared));
    const rows: LeaderboardRowView[] = [
        { name: '我', score: self, clearedStages: self, self: true, avatarColor: '#ffe45c' },
        ...FALLBACK_STAGE_RIVALS.map((rival) => {
            const val = Math.max(rival.min, self + rival.offset);
            return {
                name: rival.name,
                score: val,
                clearedStages: val,
                avatarColor: rival.color,
            };
        }),
    ];
    rows.sort((a, b) => {
        const diff = rowMetricValue(b, 'stages') - rowMetricValue(a, 'stages');
        if (diff !== 0) return diff;
        return a.self ? -1 : b.self ? 1 : 0;
    });
    return rows;
}

export function buildFallbackDailyBoard(selfDailyScore: number): LeaderboardRowView[] {
    const self = Math.max(0, Math.floor(selfDailyScore));
    const rows: LeaderboardRowView[] = [
        { name: '我', score: self, dailyScore: self, self: true, avatarColor: '#ffe45c' },
        ...FALLBACK_DAILY_RIVALS.map((rival) => {
            const val = Math.max(rival.min, self + rival.offset);
            return {
                name: rival.name,
                score: val,
                dailyScore: val,
                avatarColor: rival.color,
            };
        }),
    ];
    rows.sort((a, b) => {
        const diff = rowMetricValue(b, 'daily') - rowMetricValue(a, 'daily');
        if (diff !== 0) return diff;
        return a.self ? -1 : b.self ? 1 : 0;
    });
    return rows;
}

export function paginateLeaderboard(
    rows: readonly LeaderboardRowView[],
    tab: LeaderboardTab = 'stages',
    page = 0,
    pageSize = LB_UI.maxRows,
): LeaderboardPageSlice {
    const sorted = rows.slice().sort((a, b) => {
        const diff = rowMetricValue(b, tab) - rowMetricValue(a, tab);
        if (diff !== 0) return diff;
        return a.self ? -1 : b.self ? 1 : 0;
    });
    const safePageSize = Math.max(1, Math.floor(pageSize));
    const totalPages = Math.max(1, Math.ceil(sorted.length / safePageSize));
    const safePage = Math.max(0, Math.min(totalPages - 1, Math.floor(page)));
    const startIdx = safePage * safePageSize;
    const slice = sorted.slice(startIdx, startIdx + safePageSize);

    const selfIndex = sorted.findIndex((r) => r.self);
    const selfRow: LeaderboardRowView = selfIndex >= 0
        ? sorted[selfIndex]
        : { name: '我', score: 0, clearedStages: 0, dailyScore: 0, self: true, avatarColor: '#ffe45c' };
    const selfMetric = rowMetricValue(selfRow, tab);
    const rank = selfIndex >= 0 && selfMetric > 0 ? selfIndex + 1 : null;

    let nextTarget: { name: string; delta: number } | null = null;
    if (selfIndex > 0) {
        const target = sorted[selfIndex - 1];
        const delta = Math.max(1, rowMetricValue(target, tab) - selfMetric);
        nextTarget = { name: target.name, delta };
    } else if (selfIndex < 0 && sorted.length > 0) {
        const last = sorted[sorted.length - 1];
        const delta = Math.max(1, rowMetricValue(last, tab) - selfMetric);
        nextTarget = { name: last.name, delta };
    }

    return {
        rows: slice,
        page: safePage,
        totalPages,
        startRank: startIdx + 1,
        selfSummary: {
            rank,
            total: sorted.length,
            row: selfRow,
            nextTarget,
        },
    };
}

export const LB_UI = Object.freeze({
    /** Compact floating circular orb tucked cleanly under the top-left squad avatar. */
    buttonX: 48,
    buttonY: 112,
    buttonW: 46,
    buttonH: 46,
    /** Modal panel size (centered, fits 720x960 and notched mobile screens). */
    panelW: 580,
    panelH: 676,
    titleOffsetY: -290,
    subOffsetY: -252,
    tabOffsetY: -198,
    tabW: 252,
    tabH: 48,
    tabGap: 16,
    colHeaderOffsetY: -152,
    /** Dedicated inner viewport shared with WeChat SubContextView. */
    viewportOffsetY: 54,
    viewportW: 516,
    viewportH: 382,
    /** 5 rows + pinned self bar inside viewport. */
    rowW: 500,
    rowH: 50,
    rowGap: 58,
    maxRows: 5,
    listStartOffsetY: -104,
    selfDividerOffsetY: 164,
    selfCardOffsetY: 204,
    selfCardW: 500,
    selfCardH: 64,
    /** Bottom pagination outside SubContextView so clicks are never blocked. */
    pagerOffsetY: 286,
    pagerBtnW: 118,
    pagerBtnH: 40,
    pagerGap: 152,
    /** Top-right close button anchored inside the upper-right corner of the modal panel. */
    closeOffsetX: 260,
    closeOffsetY: -308,
    closeW: 44,
    closeH: 44,
});

function makeBox(cx: number, cy: number, w: number, h: number): LeaderboardHitBox {
    const hw = w * 0.5;
    const hh = h * 0.5;
    return { x0: cx - hw, x1: cx + hw, y0: cy - hh, y1: cy + hh, cx, cy, w, h };
}

export function leaderboardButtonHit(
    cx?: number,
    cy?: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    // Generous pad — top HUD is easy to miss on tall FIXED_WIDTH previews.
    const x = cx ?? (LB_UI.buttonX + safe.left);
    const y = cy ?? (LB_UI.buttonY + safe.top);
    const pad = 14;
    const hw = LB_UI.buttonW * 0.5 + pad;
    const hh = LB_UI.buttonH * 0.5 + pad;
    return { x0: x - hw, x1: x + hw, y0: y - hh, y1: y + hh, cx: x, cy: y };
}

export function leaderboardPanelCenter(playH: number, safe: Readonly<SafeAreaInsets> = getSafeAreaInsets()) {
    const safeH = Math.max(LB_UI.panelH + 24, playH - safe.top - safe.bottom);
    const minY = safe.top + Math.ceil(LB_UI.panelH * 0.5) + 12;
    const maxY = playH - safe.bottom - Math.ceil(LB_UI.panelH * 0.5) - 12;
    const rawY = Math.round(safe.top + safeH * 0.5);
    const y = minY <= maxY ? Math.max(minY, Math.min(maxY, rawY)) : Math.round(playH * 0.5);
    return { x: 360, y };
}

export function leaderboardPanelRect(playH: number, safe: Readonly<SafeAreaInsets> = getSafeAreaInsets()): LeaderboardHitBox {
    const { x, y } = leaderboardPanelCenter(playH, safe);
    return makeBox(x, y, LB_UI.panelW, LB_UI.panelH);
}

export function leaderboardTabHit(
    tab: LeaderboardTab,
    playH: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
): LeaderboardHitBox {
    const { x, y } = leaderboardPanelCenter(playH, safe);
    const offset = (LB_UI.tabW + LB_UI.tabGap) * 0.5;
    const cx = tab === 'stages' ? x - offset : x + offset;
    return makeBox(cx, y + LB_UI.tabOffsetY, LB_UI.tabW, LB_UI.tabH);
}

export function leaderboardViewportRect(
    playH: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
): LeaderboardHitBox {
    const { x, y } = leaderboardPanelCenter(playH, safe);
    return makeBox(x, y + LB_UI.viewportOffsetY, LB_UI.viewportW, LB_UI.viewportH);
}

export function leaderboardPagerHit(
    dir: 'prev' | 'next',
    playH: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
): LeaderboardHitBox {
    const { x, y } = leaderboardPanelCenter(playH, safe);
    const cx = dir === 'prev' ? x - LB_UI.pagerGap : x + LB_UI.pagerGap;
    return makeBox(cx, y + LB_UI.pagerOffsetY, LB_UI.pagerBtnW, LB_UI.pagerBtnH);
}

export function leaderboardCloseHit(playH: number, safe: Readonly<SafeAreaInsets> = getSafeAreaInsets()): LeaderboardHitBox {
    const { x, y } = leaderboardPanelCenter(playH, safe);
    return makeBox(x + LB_UI.closeOffsetX, y + LB_UI.closeOffsetY, LB_UI.closeW, LB_UI.closeH);
}
