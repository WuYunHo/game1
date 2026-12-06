import type { DrawCommand } from '../../combat/ZombieGatePresentation';
import {
    DEFAULT_CONTROL_MODE, DEFAULT_PIXEL_QUALITY, controlModeLabel, pixelQualityLabel,
} from '../../combat/CombatHudUi';
import {
    ACHIEVEMENT_DEFS, ACHIEVEMENT_MILESTONES, ARMORY_DEFS, BLESSING_DEFS, BLESSING_REROLL_RICE,
    HEAT_AFFIX_DEFS, HERO_DEFS, STAGES_PER_CHAPTER, TALENT_DEFS, VISA_CHARGE_MAX,
    computeMetaOverview, computeNextGoalHint, getArmoryDef, getHeroDef,
    getMaxUnlockedStage, getStageChapterList, getStageDef, getStageTheme,
    getTalentUpgradeCost, getWeaponLevel, getWeaponLevelMuls, getWeaponUpgradeCost,
    isStageCleared, isStageUnlocked, isWeaponUnlocked,
    type MetaSave,
} from '../../../meta/index';
import { OUT_UI, type ArchiveTab, type OutOfMatchHit, type OutOfMatchState } from '../OutOfMatchTypes';
import type { OutOfMatchIconKind } from '../OutOfMatchIcons';
import { getSafeAreaInsets, type SafeAreaInsets } from '../../SafeArea';
import {
    COLORS, CYBER, GUN_ICONS, TALENT_ICON_MAP, button, extraH, framePlaque,
    hasAffordableGoal, heroDeckMetrics, heroShowcaseViewport, isHot, layoutT,
    lerp, lobbyDeckMetrics, pushCyberModalShell, pushIcon, raritySlot, segmentedBar, shadowText,
    stationHeader, text, usableHeight, weaponShowcaseViewport,
} from '../OutOfMatchWidgets';

const ARCHIVE_PAGE_SIZE = 4;

/**
 * Large floating Cyberpunk Achievements & Blessings Modal:
 * - Top-right `✕` close button + mask click to close
 * - Top Stage Milestone Rewards strip (`阶段性奖励`: 2 / 4 / 6 / 8 achievements claimable!)
 * - Single-column paginated list (`单列`, 4 roomy rows per page)
 */
export function archiveModal(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    tab: ArchiveTab,
    rawPage: number,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const m = pushCyberModalShell(
        cmds,
        hits,
        hover,
        'arc-modal',
        'archive-close',
        660,
        804,
        h,
        safe,
        { border: CYBER.cyan, accent: CYBER.gold },
    );
    const cx = m.cx;
    const my0 = m.y0;
    const innerW = m.panelW - 44;
    const doneCount = meta.achievements.length;
    const claimedList = meta.claimedAchievementMilestones ?? [];

    // Header
    shadowText(cmds, 'arc-modal-title', cx, my0 + 36, '深海成就与祝福池', 26, CYBER.gold);
    text(
        cmds,
        'arc-modal-sub',
        cx,
        my0 + 64,
        `生涯：出战 ${meta.stats.runs} · 胜 ${meta.stats.wins} · 击破 ${meta.stats.totalKills} · 峰值 ${meta.stats.bestPeakUnits} 人`,
        13,
        '#9dd9e6',
    );

    // Sub-tabs row
    const tabY = my0 + 104;
    const tabGap = 10;
    const tabW = Math.floor((innerW - tabGap * 2) / 3);
    button(
        cmds, hits, hover, 'archive-tab-ach',
        cx - tabW - tabGap, tabY,
        `成就 (${doneCount}/${ACHIEVEMENT_DEFS.length})`,
        tabW, 40,
        tab === 'ach' ? COLORS.activeFill : COLORS.btnFill,
        tab === 'ach' ? COLORS.brightGold : COLORS.btnBorder,
        15, { pad: 2, rivets: false },
    );
    button(
        cmds, hits, hover, 'archive-tab-bless',
        cx, tabY,
        `祝福池 (${meta.unlockedBlessings.length}/${BLESSING_DEFS.length})`,
        tabW, 40,
        tab === 'bless' ? COLORS.activeFill : COLORS.btnFill,
        tab === 'bless' ? COLORS.brightGold : COLORS.btnBorder,
        15, { pad: 2, rivets: false },
    );
    button(
        cmds, hits, hover, 'help',
        cx + tabW + tabGap, tabY,
        '新手指南',
        tabW, 40,
        COLORS.btnFill, COLORS.btnBorder,
        15, { pad: 2, rivets: false },
    );

    // Top Stage Milestone Rewards Panel (`阶段性奖励`)
    const msH = 140;
    const msTop = my0 + 134;
    const msY = msTop + msH * 0.5;
    framePlaque(
        cmds,
        'arc-ms-box',
        cx,
        msY,
        innerW,
        msH,
        '#33343a',
        CYBER.gold,
        CYBER.cyan,
        { raised: false, soulFlames: true },
    );

    if (tab === 'ach') {
        const msRatio = Math.max(0, Math.min(1, doneCount / Math.max(1, ACHIEVEMENT_DEFS.length)));
        shadowText(cmds, 'arc-ms-title', cx - innerW * 0.5 + 84, msTop + 18, '◆ 阶段性奖励', 16, CYBER.gold);
        text(cmds, 'arc-ms-prog', cx + innerW * 0.5 - 86, msTop + 18, `成就进度 ${doneCount} / ${ACHIEVEMENT_DEFS.length}`, 13, CYBER.cyan);

        // Electric-cyan progress rail
        const barW = innerW - 36;
        const barY = msTop + 40;
        cmds.push({ id: 'arc-ms-rail-bg', kind: 'rect', x: cx, y: barY, w: barW, h: 8, fill: '#24252a', stroke: '#686a73', line: 1, radius: 0 });
        if (msRatio > 0) {
            const fillW = Math.max(8, Math.round(barW * msRatio));
            cmds.push({ id: 'arc-ms-rail-fill', kind: 'rect', x: cx - barW * 0.5 + fillW * 0.5, y: barY, w: fillW, h: 4, fill: CYBER.cyan, radius: 0 });
        }

        // 4 Claimable Milestone Reward Cards
        const gap = 10;
        const cardW = Math.floor((innerW - 28 - gap * 3) / 4);
        const cardH = 74;
        const cardY = msTop + 92;
        const startX = cx - (innerW - 28) * 0.5 + cardW * 0.5;

        for (let i = 0; i < ACHIEVEMENT_MILESTONES.length; i++) {
            const ms = ACHIEVEMENT_MILESTONES[i];
            const mx = Math.round(startX + i * (cardW + gap));
            const reached = doneCount >= ms.needCount;
            const claimed = claimedList.indexOf(ms.needCount) >= 0;
            const claimable = reached && !claimed;
            const hot = isHot(hover, mx, cardY, cardW, cardH);

            // Milestone tick dot on the progress rail above card
            cmds.push({
                id: `arc-ms-pip-${ms.needCount}`,
                kind: 'rect',
                x: mx,
                y: barY,
                w: reached ? 10 : 7,
                h: reached ? 10 : 7,
                fill: claimed ? COLORS.goodBorder : claimable ? CYBER.gold : '#1c263b',
                stroke: reached ? '#ffffff' : '#3f537a',
                line: 1.5,
                radius: 0,
            });

            framePlaque(
                cmds,
                `arc-ms-card-${ms.needCount}`,
                mx,
                hot ? cardY - 1 : cardY,
                cardW,
                cardH,
                claimed ? '#112922' : claimable ? COLORS.ctaFill : hot ? COLORS.btnHover : COLORS.btnFill,
                claimed ? COLORS.goodBorder : claimable ? CYBER.gold : hot ? CYBER.cyan : COLORS.readoutBorder,
                claimed ? COLORS.goodHi : claimable ? COLORS.ctaHi : CYBER.cyan,
                { raised: claimable || hot, pixelDots: claimable, lipHeight: 4 },
            );
            text(
                cmds,
                `arc-ms-need-${ms.needCount}`,
                mx,
                cardY - 22,
                `${ms.needCount}项 · ${ms.label}`,
                11,
                claimed ? COLORS.goodBright : claimable ? COLORS.ctaHi : COLORS.cyanBright,
            );
            shadowText(
                cmds,
                `arc-ms-rew-${ms.needCount}`,
                mx,
                cardY + 1,
                `+${ms.rewardRice}米 +${ms.rewardVisa}核`,
                13,
                claimed ? COLORS.muted : COLORS.ink,
            );
            const stateTxt = claimed ? '已领取 ✓' : claimable ? '点击领取!' : `差 ${ms.needCount - doneCount} 项`;
            const stateCol = claimed ? COLORS.goodBright : claimable ? COLORS.ctaHi : COLORS.dim;
            text(cmds, `arc-ms-st-${ms.needCount}`, mx, cardY + 23, stateTxt, 12, stateCol);

            hits.push({
                id: `claim-milestone-${ms.needCount}`,
                x0: mx - cardW * 0.5 - 2,
                x1: mx + cardW * 0.5 + 2,
                y0: cardY - cardH * 0.5 - 2,
                y1: cardY + cardH * 0.5 + 2,
            });
        }
    } else {
        const uCount = meta.unlockedBlessings.length;
        const uRatio = Math.max(0, Math.min(1, uCount / Math.max(1, BLESSING_DEFS.length)));
        shadowText(cmds, 'arc-ms-title', cx - innerW * 0.5 + 94, msTop + 26, '◆ 祝福池收集进度', 16, CYBER.gold);
        text(cmds, 'arc-ms-prog', cx + innerW * 0.5 - 88, msTop + 26, `已解锁 ${uCount} / ${BLESSING_DEFS.length}`, 14, CYBER.cyan);
        const barW = innerW - 36;
        const barY = msTop + 62;
        cmds.push({ id: 'arc-ms-rail-bg', kind: 'rect', x: cx, y: barY, w: barW, h: 10, fill: '#24252a', stroke: '#686a73', line: 1, radius: 0 });
        if (uRatio > 0) {
            const fillW = Math.max(8, Math.round(barW * uRatio));
            cmds.push({ id: 'arc-ms-rail-fill', kind: 'rect', x: cx - barW * 0.5 + fillW * 0.5, y: barY, w: fillW, h: 6, fill: CYBER.cyan, radius: 0 });
        }
        text(cmds, 'arc-ms-tip', cx, msTop + 104, '花费 VISA 核心解锁稀有祝福后，开局三选一即可刷新出强力高收益词条', 14, COLORS.muted);
    }

    // Single-Column Paginated List (`单列`, 4 rows per page)
    const listTop = msTop + msH + 14;
    const pagerY = m.y1 - 38;
    const listAvailH = Math.max(240, (pagerY - 26) - listTop);
    const rowGap = 10;
    const rowH = Math.min(96, Math.floor((listAvailH - rowGap * (ARCHIVE_PAGE_SIZE - 1)) / ARCHIVE_PAGE_SIZE));
    const row0Y = Math.round(listTop + rowH * 0.5);

    const totalItems = tab === 'ach' ? ACHIEVEMENT_DEFS.length : BLESSING_DEFS.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / ARCHIVE_PAGE_SIZE));
    const pageIdx = Math.max(0, Math.min(totalPages - 1, Math.floor(rawPage)));
    const startIdx = pageIdx * ARCHIVE_PAGE_SIZE;

    if (tab === 'ach') {
        const pageItems = ACHIEVEMENT_DEFS.slice(startIdx, startIdx + ARCHIVE_PAGE_SIZE);
        for (let i = 0; i < pageItems.length; i++) {
            const a = pageItems[i];
            const y = row0Y + i * (rowH + rowGap);
            const done = meta.achievements.indexOf(a.id) >= 0;

            framePlaque(
                cmds,
                `arc-ach-${a.id}`,
                cx,
                y,
                innerW,
                rowH,
                done ? '#264a3c' : COLORS.readoutFill,
                done ? COLORS.goodBorder : CYBER.steel,
                done ? COLORS.goodHi : CYBER.cyanMid,
                { raised: false },
            );
            const iconX = cx - innerW * 0.5 + 42;
            raritySlot(cmds, `arc-ach-well-${a.id}`, iconX, y, 44, 44, done ? COLORS.goodBorder : CYBER.tick, COLORS.well);
            pushIcon(cmds, `arc-ach-ico-${a.id}`, done ? 'check' : 'medal', iconX, y, done ? COLORS.goodBright : COLORS.muted, 2.3);

            const infoX = cx - 44;
            shadowText(cmds, `arc-ach-name-${a.id}`, infoX, y - 16, a.name, 19, done ? COLORS.goodBright : COLORS.ink);
            text(cmds, `arc-ach-desc-${a.id}`, infoX, y + 16, a.desc, 14, COLORS.muted);

            const rightX = cx + innerW * 0.5 - 102;
            cmds.push({ id: `arc-ach-rewbg-${a.id}`, kind: 'rect', x: rightX, y: y - 15, w: 172, h: 26, fill: COLORS.well, stroke: '#202c44', line: 1, alpha: 0.84, radius: 0 });
            cmds.push({ id: `arc-ach-rewbar-${a.id}`, kind: 'rect', x: rightX - 84, y: y - 15, w: 3, h: 22, fill: done ? COLORS.goodBorder : CYBER.gold, radius: 0 });
            text(cmds, `arc-ach-rew-${a.id}`, rightX + 2, y - 15, `+${a.rewardRice}米饭 +${a.rewardVisa}核心`, 13, CYBER.gold);
            text(cmds, `arc-ach-st-${a.id}`, rightX, y + 18, done ? '已达成 ✓' : '未达成', 14, done ? COLORS.goodBright : COLORS.dim);
        }
    } else {
        const pageItems = BLESSING_DEFS.slice(startIdx, startIdx + ARCHIVE_PAGE_SIZE);
        for (let i = 0; i < pageItems.length; i++) {
            const b = pageItems[i];
            const y = row0Y + i * (rowH + rowGap);
            const unlocked = meta.unlockedBlessings.indexOf(b.id) >= 0;
            const canBuy = !unlocked && meta.visaCores >= b.unlockVisa;
            const hot = !unlocked && isHot(hover, cx, y, innerW, rowH);

            framePlaque(
                cmds,
                `arc-bls-${b.id}`,
                cx,
                hot ? y - 1 : y,
                innerW,
                rowH,
                unlocked ? COLORS.readoutFill : canBuy ? COLORS.btnFill : COLORS.disabledFill,
                hot ? CYBER.gold : unlocked ? CYBER.cyanMid : canBuy ? COLORS.ctaBorder : COLORS.disabledBorder,
                unlocked ? CYBER.cyan : COLORS.ctaHi,
                { raised: !unlocked, lip: canBuy ? COLORS.btnLip : COLORS.disabledLip, lipHeight: 4 },
            );
            const iconX = cx - innerW * 0.5 + 42;
            raritySlot(cmds, `arc-bls-well-${b.id}`, iconX, y, 44, 44, unlocked ? CYBER.cyan : CYBER.gold, COLORS.well);
            pushIcon(cmds, `arc-bls-ico-${b.id}`, unlocked ? 'blessing' : 'lock', iconX, y, unlocked ? COLORS.cyanBright : CYBER.gold, 2.3);

            const infoX = cx - 44;
            shadowText(cmds, `arc-bls-name-${b.id}`, infoX, y - 24, b.name, 18, unlocked ? COLORS.ink : CYBER.gold);
            text(cmds, `arc-bls-g-${b.id}`, infoX, y + 1, `▲ ${b.benefitText}`, 13, COLORS.goodBright);
            text(cmds, `arc-bls-b-${b.id}`, infoX, y + 23, `▼ ${b.costText}`, 13, COLORS.badBright);

            const rightX = cx + innerW * 0.5 - 92;
            cmds.push({
                id: `arc-bls-bbg-${b.id}`,
                kind: 'rect',
                x: rightX,
                y,
                w: 152,
                h: 36,
                fill: unlocked ? '#0d2633' : canBuy ? '#4a3108' : COLORS.well,
                stroke: unlocked ? CYBER.cyan : canBuy ? CYBER.gold : '#24304a',
                line: 1.5,
                radius: 0,
            });
            text(
                cmds,
                `arc-bls-st-${b.id}`,
                rightX,
                y,
                unlocked ? '已解锁 ✓' : `解锁 ${b.unlockVisa}核心`,
                14,
                unlocked ? CYBER.cyan : canBuy ? CYBER.gold : COLORS.muted,
            );
            if (!unlocked) {
                hits.push({ id: `unlock-blessing-${b.id}`, x0: cx - innerW * 0.5 - 2, x1: cx + innerW * 0.5 + 2, y0: y - rowH * 0.5 - 2, y1: y + rowH * 0.5 + 2 });
            }
        }
    }

    // Bottom pagination controls
    const canPrev = pageIdx > 0;
    const canNext = pageIdx < totalPages - 1;
    button(
        cmds, hits, hover, 'archive-page-prev',
        cx - 156, pagerY, '◀ 上页', 124, 36,
        canPrev ? COLORS.btnFill : COLORS.disabledFill,
        canPrev ? COLORS.btnBorder : COLORS.disabledBorder,
        15, { pad: 2, rivets: false, disabled: !canPrev },
    );
    cmds.push({ id: 'arc-page-pill', kind: 'rect', x: cx, y: pagerY, w: 140, h: 32, fill: COLORS.well, stroke: CYBER.steel, line: 1.5, radius: 0 });
    text(cmds, 'arc-page-txt', cx, pagerY, `${pageIdx + 1} / ${totalPages} 页`, 14, COLORS.muted);
    button(
        cmds, hits, hover, 'archive-page-next',
        cx + 156, pagerY, '下页 ▶', 124, 36,
        canNext ? COLORS.btnFill : COLORS.disabledFill,
        canNext ? COLORS.btnBorder : COLORS.disabledBorder,
        15, { pad: 2, rivets: false, disabled: !canNext },
    );
}
export function archivePage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    tab: ArchiveTab,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    stationHeader(cmds, '深海里程碑与祝福池', '达成里程碑自动发奖 · 用 VISA核心解锁稀有祝福', 144, 68, safe);
    const t = layoutT(usableHeight(h, safe));

    const tabY = 204 + safe.top;
    button(cmds, hits, hover, 'archive-tab-ach', 148, tabY, `里程碑 (${meta.achievements.length}/${ACHIEVEMENT_DEFS.length})`, 202, 48, tab === 'ach' ? COLORS.activeFill : COLORS.btnFill, tab === 'ach' ? COLORS.brightGold : COLORS.btnBorder, 17, { pad: 2, rivets: false });
    button(cmds, hits, hover, 'archive-tab-bless', 360, tabY, `祝福池 (${meta.unlockedBlessings.length}/${BLESSING_DEFS.length})`, 202, 48, tab === 'bless' ? COLORS.activeFill : COLORS.btnFill, tab === 'bless' ? COLORS.brightGold : COLORS.btnBorder, 17, { pad: 2, rivets: false });
    button(cmds, hits, hover, 'help', 572, tabY, '新手指南', 202, 48, COLORS.btnFill, COLORS.btnBorder, 17, { pad: 2, rivets: false });

    const footY = h - safe.bottom - Math.round(lerp(150, 160, t));
    const gridTop = 242 + safe.top;
    const gridBot = footY - 36;
    const maxCardH = Math.max(88, Math.floor((gridBot - gridTop - 24) / 4));
    const cardH = Math.min(Math.round(lerp(112, 172, t)), maxCardH);
    const step = Math.round((gridBot - gridTop - cardH) / 3);
    const row0Y = Math.round(gridTop + cardH * 0.5);

    if (tab === 'ach') {
        for (let i = 0; i < ACHIEVEMENT_DEFS.length; i++) {
            const a = ACHIEVEMENT_DEFS[i];
            const col = i % 2;
            const row = Math.floor(i / 2);
            const x = col === 0 ? 194 : 526;
            const y = row0Y + row * step;
            const done = meta.achievements.indexOf(a.id) >= 0;

            framePlaque(
                cmds,
                `arc-ach-${a.id}`,
                x,
                y,
                312,
                cardH,
                done ? '#172c26' : COLORS.readoutFill,
                done ? COLORS.goodBorder : COLORS.readoutBorder,
                done ? COLORS.goodHi : COLORS.readoutHi,
                { raised: false, rivets: true, rivetColor: done ? COLORS.goodBorder : COLORS.readoutBorder },
            );
            const topY = y - Math.round(cardH * 0.25);
            raritySlot(cmds, `arc-ach-well-${a.id}`, x - 116, topY, 36, 36, done ? COLORS.goodBorder : COLORS.readoutBorder, COLORS.well);
            pushIcon(cmds, `arc-ach-ico-${a.id}`, done ? 'check' : 'medal', x - 116, topY, done ? COLORS.goodBright : COLORS.dim, 2.2);
            shadowText(cmds, `arc-ach-name-${a.id}`, x - 16, topY, a.name, 18, done ? COLORS.goodBright : COLORS.ink);
            text(cmds, `arc-ach-st-${a.id}`, x + 104, topY, done ? '已完成' : '未达成', 14, done ? COLORS.goodBright : COLORS.muted);
            text(cmds, `arc-ach-desc-${a.id}`, x, y + 4, a.desc, 14, COLORS.muted);
            const rewY = y + Math.round(cardH * 0.30);
            cmds.push({ id: `arc-ach-rewbg-${a.id}`, kind: 'rect', x, y: rewY, w: 276, h: 28, fill: COLORS.well, stroke: '#202c44', line: 1, alpha: 0.78, radius: 0 });
            cmds.push({ id: `arc-ach-rewbar-${a.id}`, kind: 'rect', x: x - 136, y: rewY, w: 3, h: 24, fill: done ? COLORS.goodBorder : COLORS.gold, radius: 0 });
            text(cmds, `arc-ach-rew-${a.id}`, x, rewY, `+${a.rewardRice}米饭  +${a.rewardVisa}核心`, 15, COLORS.brightGold);
        }
    } else {
        for (let i = 0; i < BLESSING_DEFS.length; i++) {
            const b = BLESSING_DEFS[i];
            const col = i % 2;
            const row = Math.floor(i / 2);
            const x = col === 0 ? 194 : 526;
            const y = row0Y + row * step;
            const unlocked = meta.unlockedBlessings.indexOf(b.id) >= 0;
            const canBuy = !unlocked && meta.visaCores >= b.unlockVisa;
            const hot = !unlocked && isHot(hover, x, y, 312, cardH);

            framePlaque(
                cmds,
                `arc-bls-${b.id}`,
                x,
                hot ? y - 1 : y,
                312,
                cardH,
                unlocked ? COLORS.readoutFill : canBuy ? COLORS.btnFill : COLORS.disabledFill,
                hot ? COLORS.brightGold : unlocked ? COLORS.cyan : canBuy ? COLORS.ctaBorder : COLORS.disabledBorder,
                unlocked ? COLORS.cyanBright : COLORS.ctaHi,
                { raised: !unlocked, lip: canBuy ? COLORS.btnLip : COLORS.disabledLip, lipHeight: 5, rivets: true },
            );
            const topY = y - Math.round(cardH * 0.25);
            raritySlot(cmds, `arc-bls-well-${b.id}`, x - 116, topY, 36, 36, unlocked ? COLORS.cyan : COLORS.gold, COLORS.well);
            pushIcon(cmds, `arc-bls-ico-${b.id}`, unlocked ? 'blessing' : 'lock', x - 116, topY, unlocked ? COLORS.cyanBright : COLORS.brightGold, 2.2);
            shadowText(cmds, `arc-bls-name-${b.id}`, x - 16, topY, b.name, 18, unlocked ? COLORS.ink : COLORS.muted);
            text(cmds, `arc-bls-st-${b.id}`, x + 104, topY, unlocked ? '已解锁' : `${b.unlockVisa}核心`, 14, unlocked ? COLORS.cyanBright : COLORS.brightGold);
            text(cmds, `arc-bls-g-${b.id}`, x, y + 4, `▲ ${b.benefitText}`, 14, COLORS.goodBright);
            const botY = y + Math.round(cardH * 0.30);
            cmds.push({ id: `arc-bls-bbg-${b.id}`, kind: 'rect', x, y: botY, w: 276, h: 28, fill: COLORS.well, stroke: '#202c44', line: 1, alpha: 0.78, radius: 0 });
            cmds.push({ id: `arc-bls-bbar-${b.id}`, kind: 'rect', x: x - 136, y: botY, w: 3, h: 24, fill: unlocked ? COLORS.badBorder : COLORS.gold, radius: 0 });
            text(cmds, `arc-bls-b-${b.id}`, x, botY, unlocked ? `▼ ${b.costText}` : `点此解锁 (${b.unlockVisa}核心)`, 14, unlocked ? COLORS.badBright : COLORS.brightGold);
            if (!unlocked) {
                hits.push({ id: `unlock-blessing-${b.id}`, x0: x - 159, x1: x + 159, y0: y - cardH * 0.5 - 3, y1: y + cardH * 0.5 + 3 });
            }
        }
    }

    framePlaque(cmds, 'arc-stats', 360, footY, 648, 46, COLORS.readoutFill, COLORS.readoutBorder, COLORS.readoutHi, { raised: false });
    text(
        cmds,
        'arc-stats-txt',
        360,
        footY,
        `生涯：出战 ${meta.stats.runs} · 胜 ${meta.stats.wins} · 击破 ${meta.stats.totalKills} · 峰值 ${meta.stats.bestPeakUnits} 人`,
        15,
        COLORS.cyanBright,
    );
}

export function resultsPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    state: OutOfMatchState,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const settlement = state.lastSettlement;
    const won = settlement ? settlement.won : state.result === 'won';
    const hero = getHeroDef(meta.selectedHero);
    const stageName = settlement?.stageName ?? getStageDef(meta.selectedStage).name;
    const blessingName = settlement?.blessingName ?? '无祝福';
    const score = state.score ?? 0;
    const kills = state.kills ?? 0;
    const peak = state.peakUnits ?? 0;
    const elapsed = Math.floor(state.elapsed ?? 0);
    const t = layoutT(usableHeight(h, safe));

    stationHeader(cmds, won ? '前线守住 · 胜利凯旋！' : '小队覆灭 · 撤离返航', `${hero.name} · ${stageName} · 祝福：${blessingName}`, 144, 68, safe);

    const subBtnY = h - safe.bottom - Math.round(lerp(50, 74, t));
    const retryY = subBtnY - Math.round(lerp(86, 100, t));
    const goalY = retryY - Math.round(lerp(76, 88, t));
    const ecoH = Math.round(lerp(196, 228, t));
    const ecoY = goalY - Math.round(ecoH * 0.5 + lerp(36, 44, t));
    const combatH = Math.round(lerp(134, 162, t));
    const combatY = ecoY - Math.round(ecoH * 0.5 + combatH * 0.5 + lerp(16, 22, t));

    framePlaque(
        cmds,
        'res-combat',
        360,
        combatY,
        648,
        combatH,
        won ? '#161b26' : '#2e1620',
        won ? COLORS.brightGold : COLORS.badBorder,
        won ? COLORS.ctaHi : COLORS.badHi,
        {
            raised: false,
            rivets: true,
            rivetColor: won ? COLORS.brightGold : COLORS.badBorder,
            soulFlames: true,
            flameTone: won ? 'gold' : 'crimson',
        },
    );
    const metrics: Array<[string, string, string]> = [
        ['得分', String(score), COLORS.brightGold],
        ['击破', String(kills), COLORS.ink],
        ['人数峰值', String(peak), COLORS.ink],
        ['存活时长', `${elapsed}s`, COLORS.cyanBright],
    ];
    const metricY = combatY - Math.round(combatH * 0.14);
    for (let i = 0; i < metrics.length; i++) {
        const [lbl, val, col] = metrics[i];
        const mx = 122 + i * 158;
        raritySlot(cmds, `res-mwell-${i}`, mx, metricY, 138, Math.round(combatH * 0.50), won ? COLORS.arcane : COLORS.badBorder, COLORS.well);
        text(cmds, `res-mlbl-${i}`, mx, metricY - 20, lbl, 15, COLORS.muted);
        shadowText(cmds, `res-mval-${i}`, mx, metricY + 12, val, 28, col);
    }
    text(
        cmds,
        'res-tip',
        360,
        combatY + Math.round(combatH * 0.34),
        won
            ? (settlement?.unlockedNextStage
                ? `已自动解锁第 ${settlement.unlockedNextStage} 关！全部战利品已存入深海仓库`
                : '关卡已清空！全部战利品已存入深海仓库')
            : '遇到双减益门可走空道，或用米饭点天赋后再战',
        16,
        won ? COLORS.goodBright : COLORS.badBright,
    );

    const riceGain = (settlement?.riceEarned ?? 0) + (settlement?.riceFromAchievements ?? 0);
    const visaGain = settlement?.visaEarned ?? 0;
    framePlaque(cmds, 'res-economy', 360, ecoY, 648, ecoH, COLORS.readoutFill, COLORS.gold, COLORS.brightGold, { raised: false, rivets: true });
    shadowText(cmds, 'res-eco-hdr', 360, ecoY - Math.round(ecoH * 0.38), '本局双货币结算', 19, COLORS.ink);

    const vaultY = ecoY - Math.round(ecoH * 0.08);
    raritySlot(cmds, 'res-rice-well', 202, vaultY, 284, 74, COLORS.gold, COLORS.well);
    pushIcon(cmds, 'res-rice-ico', 'rice', 98, vaultY, COLORS.brightGold, 3);
    shadowText(cmds, 'res-rice-gain', 236, vaultY - 14, `米饭 +${riceGain}`, 26, COLORS.brightGold);
    text(
        cmds,
        'res-rice-det',
        236,
        vaultY + 18,
        settlement
            ? `基础 ${settlement.riceBase} · 加成 +${settlement.riceBonus}${settlement.riceFromAchievements > 0 ? ` · 成就 +${settlement.riceFromAchievements}` : ''}`
            : '基础结算 + 倍率加成',
        14,
        COLORS.muted,
    );

    raritySlot(cmds, 'res-visa-well', 518, vaultY, 284, 74, COLORS.cyan, COLORS.well);
    pushIcon(cmds, 'res-visa-ico', 'visa', 414, vaultY, COLORS.cyanBright, 3);
    shadowText(cmds, 'res-visa-gain', 552, vaultY - 14, `VISA核心 +${visaGain}`, 26, COLORS.cyanBright);
    text(
        cmds,
        'res-visa-det',
        552,
        vaultY + 18,
        settlement
            ? `通关+${settlement.visaFromClear} · 词条+${settlement.visaFromAffixAndBlessing} · 充能+${settlement.visaFromCharge}`
            : '通关与充能奖励',
        14,
        COLORS.muted,
    );

    const chgY = ecoY + Math.round(ecoH * 0.22);
    segmentedBar(cmds, 'res-charge-bar', 132, chgY, 128, 16, meta.visaCharge, VISA_CHARGE_MAX, COLORS.cyanBright);
    const chargeText = settlement?.chargeTriggered
        ? `保底充能已满！+1 VISA核心 (${meta.visaCharge}/${VISA_CHARGE_MAX})`
        : `保底充能 ${meta.visaCharge}/${VISA_CHARGE_MAX}（满3格 +1 VISA核心）`;
    text(cmds, 'res-charge-txt', 442, chgY, chargeText, 15, settlement?.chargeTriggered ? COLORS.goodBright : COLORS.cyanBright);

    const achText = settlement && settlement.newAchievements.length > 0
        ? `达成新成就 ${settlement.newAchievements.length} 项！额外 +${settlement.riceFromAchievements} 米饭 / +${settlement.visaFromAchievements} 核心`
        : `当前库存：${meta.rice} 米饭 · ${meta.visaCores} VISA核心`;
    text(cmds, 'res-ach-txt', 360, ecoY + Math.round(ecoH * 0.39), achText, 15, settlement && settlement.newAchievements.length > 0 ? COLORS.brightGold : COLORS.muted);

    const goal = computeNextGoalHint(meta);
    framePlaque(cmds, 'res-goal', 360, goalY, 648, 48, COLORS.readoutFill, COLORS.gold, COLORS.brightGold, { raised: false });
    pushIcon(cmds, 'res-goal-ico', 'talent', 66, goalY, COLORS.brightGold, 2.2);
    text(cmds, 'res-goal-txt', 376, goalY, `下一步建议：${goal.text}`, 16, COLORS.brightGold);

    button(
        cmds,
        hits,
        hover,
        'result-retry',
        360,
        retryY,
        won ? `挑战第 ${meta.selectedStage} 关` : `重试第 ${meta.selectedStage} 关`,
        440,
        Math.round(lerp(66, 78, t)),
        COLORS.ctaFill,
        COLORS.ctaBorder,
        26,
        { lip: COLORS.ctaLip, hi: COLORS.ctaHi, icon: 'play', iconColor: COLORS.ctaHi, pad: 3 },
    );
    button(cmds, hits, hover, 'result-upgrade', 196, subBtnY, '前往强化', 306, Math.round(lerp(56, 64, t)), COLORS.btnFill, COLORS.ctaBorder, 20, { icon: 'talent', iconColor: COLORS.brightGold, pad: 3 });
    button(cmds, hits, hover, 'result-home', 524, subBtnY, '返回大厅', 306, Math.round(lerp(56, 64, t)), COLORS.btnFill, COLORS.btnBorder, 20, { icon: 'station', iconColor: COLORS.ink, pad: 3 });
}

export function settingsModal(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    state: OutOfMatchState,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const quality = state.pixelQuality ?? DEFAULT_PIXEL_QUALITY;
    const controlMode = state.controlMode ?? DEFAULT_CONTROL_MODE;
    const m = pushCyberModalShell(
        cmds,
        hits,
        hover,
        'set-modal',
        'settings-close',
        620,
        504,
        h,
        safe,
        { border: CYBER.cyan, accent: CYBER.gold },
    );
    const cx = m.cx;
    const my0 = m.y0;
    const rowW = m.panelW - 52;
    const leftX = cx - rowW * 0.5;
    const iconX = leftX + 42;
    const labelX = leftX + 204;
    const valW = Math.min(184, Math.round(rowW * 0.34));
    const valX = cx + rowW * 0.5 - valW * 0.5 - 14;

    shadowText(cmds, 'set-modal-title', cx, my0 + 40, '系统设置', 28, CYBER.gold);
    text(cmds, 'set-modal-sub', cx, my0 + 72, '调整游戏内像素画质与操作模式', 14, '#9dd9e6');

    const rows: Array<{
        id: string;
        y: number;
        h: number;
        title: string;
        sub: string;
        value: string;
        icon: OutOfMatchIconKind;
        iconColor: string;
        warn?: boolean;
    }> = [
        {
            id: 'setting-quality',
            y: my0 + 154,
            h: 92,
            title: '画质',
            sub: '像素分辨率 · 1 / 1/2 / 1/4',
            value: pixelQualityLabel(quality),
            icon: 'blessing',
            iconColor: COLORS.brightGold,
        },
        {
            id: 'setting-0',
            y: my0 + 260,
            h: 92,
            title: '操作模式',
            sub: controlMode === 'gesture' ? '手指左右拖动 · 跟指换道' : '屏幕左右按键 · 点击换道',
            value: controlModeLabel(controlMode),
            icon: 'gear',
            iconColor: COLORS.cyanBright,
        },
        {
            id: 'setting-reset',
            y: my0 + 362,
            h: 80,
            title: '局外存档',
            sub: state.resetConfirmPending ? '再次点击确认清空全部进度！' : '清空米饭 / 核心 / 天赋进度',
            value: state.resetConfirmPending ? '确认清空' : '重置存档',
            icon: 'skull',
            iconColor: state.resetConfirmPending ? COLORS.badBright : COLORS.muted,
            warn: Boolean(state.resetConfirmPending),
        },
    ];

    for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const hot = isHot(hover, cx, r.y, rowW, r.h);
        const drawY = hot ? r.y - 1 : r.y;
        framePlaque(
            cmds,
            `set-modal-row-${i}`,
            cx,
            drawY,
            hot ? rowW + 4 : rowW,
            r.h,
            r.warn ? COLORS.badFill : hot ? COLORS.btnHover : COLORS.btnFill,
            r.warn ? COLORS.badBorder : hot ? COLORS.brightGold : COLORS.btnBorder,
            r.warn ? COLORS.badHi : hot ? COLORS.ctaHi : COLORS.btnHi,
            { raised: true, lip: r.warn ? COLORS.badLip : COLORS.btnLip, lipHeight: 5, rivets: true },
        );
        raritySlot(cmds, `set-modal-well-${i}`, iconX, drawY, 44, 44, r.warn ? COLORS.badBorder : r.iconColor, COLORS.well);
        pushIcon(cmds, `set-modal-ico-${i}`, r.icon, iconX, drawY, r.iconColor, 2.4);
        shadowText(cmds, `set-modal-lbl-${i}`, labelX, drawY - 14, r.title, 21, COLORS.ink);
        text(cmds, `set-modal-sub-${i}`, labelX, drawY + 15, r.sub, 13, r.warn ? COLORS.badBright : COLORS.muted);
        raritySlot(cmds, `set-modal-valbg-${i}`, valX, drawY, valW, 40, r.warn ? COLORS.badBorder : COLORS.gold, COLORS.well);
        text(cmds, `set-modal-val-${i}`, valX, drawY, `${r.value} ▸`, 16, r.warn ? COLORS.badBright : COLORS.brightGold);
        hits.push({
            id: r.id,
            x0: cx - rowW * 0.5 - 2,
            x1: cx + rowW * 0.5 + 2,
            y0: r.y - r.h * 0.5 - 2,
            y1: r.y + r.h * 0.5 + 2,
        });
    }

    text(cmds, 'set-modal-hint', cx, m.y1 - 36, '点击空白遮罩或右上角 ✕ 关闭', 13, COLORS.dim);
}

export function settingsPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    state: OutOfMatchState,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const quality = state.pixelQuality ?? DEFAULT_PIXEL_QUALITY;
    const controlMode = state.controlMode ?? DEFAULT_CONTROL_MODE;
    stationHeader(cmds, '系统设置', '像素画质、操作模式与本地深海肉鸽存档管理', 144, 68, safe);
    const t = layoutT(usableHeight(h, safe));

    const rows: Array<{ label: string; value: string; hitId: string | null; icon: OutOfMatchIconKind }> = [
        { label: '画质（像素分辨率）', value: pixelQualityLabel(quality), hitId: 'setting-quality', icon: 'blessing' },
        { label: '操作模式（点击切换）', value: controlModeLabel(controlMode), hitId: 'setting-0', icon: 'gear' },
        { label: '键盘换道', value: '← → / A D', hitId: null, icon: 'map' },
        { label: '局外肉鸽存档', value: state.resetConfirmPending ? '再次点击确认清空！' : '清空米饭/核心/天赋', hitId: 'setting-reset', icon: 'skull' },
    ];

    const rowH = Math.round(lerp(78, 98, t));
    const step = Math.round(lerp(96, 126, t));
    const row0Y = safe.top + Math.round(lerp(248, 286, t));

    for (let i = 0; i < rows.length; i++) {
        const r = rows[i];
        const y = row0Y + i * step;
        const clickable = Boolean(r.hitId);
        const hot = clickable && isHot(hover, 360, y, 624, rowH);
        const warn = r.hitId === 'setting-reset' && state.resetConfirmPending;

        framePlaque(
            cmds,
            `set-row-${i}`,
            360,
            hot ? y - 1 : y,
            624,
            rowH,
            warn ? COLORS.badFill : clickable ? (hot ? COLORS.btnHover : COLORS.btnFill) : COLORS.readoutFill,
            warn ? COLORS.badBorder : hot ? COLORS.brightGold : clickable ? COLORS.btnBorder : COLORS.readoutBorder,
            warn ? COLORS.badHi : clickable ? COLORS.btnHi : COLORS.readoutHi,
            { raised: clickable, lip: warn ? COLORS.badLip : COLORS.btnLip, lipHeight: 5, rivets: true },
        );
        raritySlot(cmds, `set-well-${i}`, 96, y, 46, 46, warn ? COLORS.badBorder : COLORS.arcane, COLORS.well);
        pushIcon(cmds, `set-ico-${i}`, r.icon, 96, y, warn ? COLORS.badBright : COLORS.cyanBright, 2.5);
        shadowText(cmds, `set-lbl-${i}`, 254, y, r.label, 20, COLORS.ink);
        raritySlot(cmds, `set-valbg-${i}`, 544, y, 200, 42, clickable ? (warn ? COLORS.badBorder : COLORS.gold) : COLORS.readoutBorder, COLORS.well);
        text(cmds, `set-val-${i}`, 544, y, clickable ? `${r.value} ▸` : r.value, 17, clickable ? (warn ? COLORS.badBright : COLORS.brightGold) : COLORS.muted);

        if (r.hitId) {
            hits.push({ id: r.hitId, x0: 46, x1: 674, y0: y - rowH * 0.5 - 3, y1: y + rowH * 0.5 + 3 });
        }
    }

    const closeY = h - safe.bottom - Math.round(lerp(166, 190, t));
    button(cmds, hits, hover, 'settings-close', 360, closeY, '返回大厅', 320, 66, COLORS.btnFill, COLORS.cyanBright, 21, { icon: 'station', iconColor: COLORS.ink });
}

export function helpPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    stationHeader(cmds, '深海远征指南', '四步掌握三车道战斗与肉鸽外循环', 144, 68, safe);
    const t = layoutT(usableHeight(h, safe));

    const cards: Array<[string, string, string, OutOfMatchIconKind, string]> = [
        ['01', '三道自动射', '左右换道选门增减人数，打碎武器箱升级枪械', 'gun1', COLORS.cyanBright],
        ['02', '每局赚米饭', '无论胜负都能获得米饭，用于升级天赋、武器和英雄', 'rice', COLORS.brightGold],
        ['03', '攒VISA核心', '解锁武器/祝福，满级天赋·武器·英雄均可耗核心觉醒并重置等级', 'visa', COLORS.cyanBright],
        ['04', '祝福与词条', '开局三选一祝福 + 站点危险词条，每局体验不同', 'blessing', COLORS.goodBright],
    ];

    const cardH = Math.round(lerp(92, 126, t));
    const step = Math.round(lerp(108, 148, t));
    const card0Y = safe.top + Math.round(lerp(246, 286, t));

    for (let i = 0; i < cards.length; i++) {
        const [num, heading, copy, icon, accent] = cards[i];
        const y = card0Y + i * step;
        framePlaque(cmds, `hlp-card-${i}`, 360, y, 636, cardH, COLORS.readoutFill, accent, accent, { raised: false, rivets: true, rivetColor: accent });
        raritySlot(cmds, `hlp-well-${i}`, 94, y, 60, cardH - 28, accent, COLORS.well);
        pushIcon(cmds, `hlp-ico-${i}`, icon, 94, y - 10, accent, 2.7);
        text(cmds, `hlp-num-${i}`, 94, y + Math.round((cardH - 26) * 0.5 - 12), num, 15, COLORS.brightGold);
        shadowText(cmds, `hlp-title-${i}`, 254, y - 18, heading, 22, COLORS.ink);
        text(cmds, `hlp-copy-${i}`, 402, y + 18, copy, 15, COLORS.muted);
    }

    const closeY = h - safe.bottom - Math.round(lerp(166, 190, t));
    button(cmds, hits, hover, 'help-close', 360, closeY, '返回大厅', 320, 64, COLORS.btnFill, COLORS.cyanBright, 21, { icon: 'station', iconColor: COLORS.ink });
}

