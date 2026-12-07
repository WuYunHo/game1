import type { DrawCommand } from '../../combat/ZombieGatePresentation';
import {
    ACHIEVEMENT_DEFS, ARMORY_DEFS, BLESSING_DEFS, BLESSING_REROLL_RICE,
    HEAT_AFFIX_DEFS, HERO_DEFS, STAGES_PER_CHAPTER, TALENT_DEFS, VISA_CHARGE_MAX,
    computeMetaOverview, computeNextGoalHint, getArmoryDef, getHeroDef,
    getMaxUnlockedStage, getStageChapterList, getStageDef, getStageTheme,
    getTalentUpgradeCost, getWeaponLevel, getWeaponLevelMuls, getWeaponUpgradeCost,
    isStageCleared, isStageUnlocked, isWeaponUnlocked,
    type BlessingDef, type MetaSave,
} from '../../../meta/index';
import { OUT_UI, type OutOfMatchHit, type OutOfMatchState } from '../OutOfMatchTypes';
import { getSafeAreaInsets, type SafeAreaInsets } from '../../SafeArea';
import {
    COLORS, GUN_ICONS, TALENT_ICON_MAP, button, extraH, framePlaque,
    hasAffordableGoal, heroDeckMetrics, heroShowcaseViewport, isHot, layoutT,
    lerp, lobbyDeckMetrics, pushIcon, raritySlot, segmentedBar, shadowText,
    stationHeader, text, usableHeight, weaponShowcaseViewport,
} from '../OutOfMatchWidgets';
export function blessingPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    offer: BlessingDef[],
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const isFirstBlessing = meta.stats.runs === 0 || (meta.tutorial?.seenTips?.indexOf('blessing_intro') ?? -1) < 0;
    const subText = isFirstBlessing
        ? '新手提示：绿字加战力、红字是代价，建议先选带 ★ 标记协议'
        : '肉鸽构筑先导：选一项祝福带入本局（收益与代价并存）';
    stationHeader(cmds, '出发祝福 · 三选一', subText, 144, 68, safe);

    // Highlight one beginner-friendly recommendation on early runs without adding extra hit targets
    let recommendedIdx = -1;
    if (isFirstBlessing && offer.length > 0) {
        const pref = ['safe_navigator', 'extra_squad_risk', 'heavy_caliber'];
        for (const pid of pref) {
            const found = offer.findIndex(b => b.id === pid);
            if (found >= 0) {
                recommendedIdx = found;
                break;
            }
        }
        if (recommendedIdx < 0) recommendedIdx = 0;
    }

    const t = layoutT(usableHeight(h, safe));
    const backY = h - safe.bottom - Math.round(lerp(44, 62, t));
    const actionY = backY - Math.round(lerp(68, 86, t));
    const topLimit = 184 + safe.top;
    const availH = Math.max(420, (actionY - 46) - topLimit);
    const maxCardH = Math.max(124, Math.floor((availH - 28) / 3));
    const cardH = Math.min(Math.round(lerp(166, 216, t)), maxCardH);
    const maxStep = Math.floor((availH - cardH) / 2);
    const step = Math.max(cardH + 10, Math.min(Math.round(lerp(186, 246, t)), maxStep));
    const firstY = Math.round((topLimit + (actionY - 46) - step * 2) * 0.5);

    for (let i = 0; i < 3; i++) {
        const b = offer[i];
        if (!b) continue;
        const y = firstY + i * step;
        const hot = isHot(hover, 360, y, 648, cardH);
        const rare = b.unlockVisa > 0;
        const recommended = i === recommendedIdx;
        const accent = recommended ? COLORS.goodBright : rare ? COLORS.brightGold : COLORS.cyanBright;

        framePlaque(
            cmds,
            `bless-card-${i}`,
            360,
            hot ? y - 1 : y,
            hot ? 652 : 648,
            cardH,
            hot ? COLORS.btnHover : COLORS.btnFill,
            hot ? COLORS.brightGold : accent,
            hot ? COLORS.ctaHi : COLORS.btnHi,
            { raised: true, lip: COLORS.btnLip, lipHeight: 6, rivets: true, rivetColor: accent },
        );

        const wellX = 104;
        const wellH = cardH - 36;
        raritySlot(cmds, `bless-well-${i}`, wellX, y, 96, wellH, accent, COLORS.well);
        pushIcon(cmds, `bless-ico-${i}`, 'blessing', wellX, y - 16, accent, 3.6);
        text(
            cmds,
            `bless-tag-${i}`,
            wellX,
            y + wellH * 0.5 - 20,
            recommended ? '★ 新手推荐' : rare ? '稀有协议' : '常规协议',
            14,
            accent,
        );

        const cx = 390;
        shadowText(cmds, `bless-name-${i}`, cx, y - Math.round(cardH * 0.28), b.name, 26, rare ? COLORS.brightGold : COLORS.ink);
        const stripH = Math.round(lerp(36, 44, t));
        cmds.push({ id: `bless-good-bg-${i}`, kind: 'rect', x: cx, y: y + 2, w: 380, h: stripH, fill: '#184237', alpha: 0.88, radius: 0 });
        cmds.push({ id: `bless-good-bar-${i}`, kind: 'rect', x: cx - 188, y: y + 2, w: 4, h: stripH, fill: COLORS.goodBorder, radius: 0 });
        text(cmds, `bless-good-${i}`, cx, y + 2, `▲ ${b.benefitText}`, 19, COLORS.goodBright);
        cmds.push({ id: `bless-bad-bg-${i}`, kind: 'rect', x: cx, y: y + stripH + 10, w: 380, h: stripH - 2, fill: '#472133', alpha: 0.88, radius: 0 });
        cmds.push({ id: `bless-bad-bar-${i}`, kind: 'rect', x: cx - 188, y: y + stripH + 10, w: 4, h: stripH - 2, fill: COLORS.badBorder, radius: 0 });
        text(cmds, `bless-bad-${i}`, cx, y + stripH + 10, `▼ ${b.costText}`, 17, COLORS.badBright);

        framePlaque(cmds, `bless-go-${i}`, 632, y + 18, 86, 42, rare ? COLORS.ctaFill : COLORS.activeFill, accent, COLORS.ink, { raised: true, pixelDots: true });
        text(cmds, `bless-go-txt-${i}`, 632, y + 18, '选定 ▸', 16, COLORS.ink);

        hits.push({ id: `pick-blessing-${i}`, x0: 34, x1: 686, y0: y - cardH * 0.5 - 3, y1: y + cardH * 0.5 + 3 });
    }

    const canReroll = meta.rice >= BLESSING_REROLL_RICE;
    button(
        cmds,
        hits,
        hover,
        'reroll-blessing',
        196,
        actionY,
        `刷新 (${BLESSING_REROLL_RICE} 米饭)`,
        310,
        Math.round(lerp(56, 68, t)),
        canReroll ? COLORS.ctaFill : COLORS.disabledFill,
        canReroll ? COLORS.ctaBorder : COLORS.disabledBorder,
        20,
        {
            lip: canReroll ? COLORS.ctaLip : COLORS.disabledLip,
            icon: 'dice',
            iconColor: canReroll ? COLORS.ctaHi : COLORS.dim,
            pad: 3,
        },
    );
    button(
        cmds,
        hits,
        hover,
        'skip-blessing',
        524,
        actionY,
        '不带祝福出发',
        310,
        Math.round(lerp(56, 68, t)),
        COLORS.btnFill,
        COLORS.cyanBright,
        20,
        { icon: 'play', iconColor: COLORS.ink, pad: 3 },
    );
    button(cmds, hits, hover, 'back-lobby', 360, backY, '返回大厅', 300, Math.round(lerp(48, 58, t)), COLORS.btnFill, COLORS.btnBorder, 19);
}

