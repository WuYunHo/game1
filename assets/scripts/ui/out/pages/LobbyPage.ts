import type { DrawCommand } from '../../combat/ZombieGatePresentation';
import {
    ACHIEVEMENT_DEFS, ARMORY_DEFS, BLESSING_DEFS, BLESSING_REROLL_RICE,
    HEAT_AFFIX_DEFS, HERO_DEFS, STAGES_PER_CHAPTER, TALENT_DEFS, VISA_CHARGE_MAX,
    computeMetaOverview, computeNextGoalHint, getArmoryDef, getHeroDef,
    getMaxUnlockedStage, getStageChapterList, getStageDef, getStageTheme,
    getTalentUpgradeCost, getWeaponLevel, getWeaponLevelMuls, getWeaponUpgradeCost,
    isStageCleared, isStageUnlocked, isWeaponUnlocked,
    type MetaSave,
} from '../../../meta/index';
import { OUT_UI, type OutOfMatchHit, type OutOfMatchState } from '../OutOfMatchTypes';
import { getSafeAreaInsets, type SafeAreaInsets } from '../../SafeArea';
import {
    COLORS, GUN_ICONS, TALENT_ICON_MAP, button, extraH, framePlaque,
    hasAffordableGoal, heroDeckMetrics, heroShowcaseViewport, isHot, layoutT,
    lerp, lobbyDeckMetrics, pushIcon, segmentedBar, shadowText, stationHeader,
    text, weaponShowcaseViewport,
} from '../OutOfMatchWidgets';
export function lobbyPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    infoOpen: boolean,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const stage = getStageDef(meta.selectedStage);
    const hero = getHeroDef(meta.selectedHero);
    const weapon = getArmoryDef(meta.equippedWeapon);
    const overview = computeMetaOverview(meta);
    const goal = computeNextGoalHint(meta);
    const canUpgrade = hasAffordableGoal(meta);
    const m = lobbyDeckMetrics(h, infoOpen, safe);
    const t = m.t;

    stationHeader(
        cmds,
        stage.fullTitle,
        `${hero.name} · 已通关 ${meta.highestClearedStage} 关 · 时长 ${stage.duration}s · 难度 ×${overview.difficulty.toFixed(2)}`,
        144,
        68,
        safe,
    );

    // Floating corner status readouts (recessed, non-clickable, crisp typography)
    const badgeY = safe.top + Math.round(lerp(220, 226, t));
    framePlaque(cmds, 'lobby-squad-badge', 124, badgeY, 208, 62, COLORS.readoutFill, hero.accent, COLORS.readoutHi, { alpha: 0.90, raised: false });
    cmds.push({ id: 'lobby-squad-well', kind: 'rect', x: 48, y: badgeY, w: 42, h: 42, fill: COLORS.well, radius: 0 });
    cmds.push({ id: 'lobby-squad-ico', kind: 'image', x: 48, y: badgeY, w: 38, h: 38, asset: hero.asset });
    const heroTag = overview.selectedHeroAwaken > 0
        ? `${hero.name} 觉${overview.selectedHeroAwaken} LV.${overview.selectedHeroLevel}`
        : `${hero.name} LV.${overview.selectedHeroLevel}`;
    text(cmds, 'lobby-squad-lbl', 148, badgeY - 13, heroTag, 14, overview.selectedHeroAwaken > 0 ? COLORS.awakenBright : hero.accent);
    shadowText(cmds, 'lobby-squad-val', 148, badgeY + 12, `开局 ${overview.initialUnits} / ${overview.maxUnits}`, 19, COLORS.ink);

    framePlaque(cmds, 'lobby-arm-badge', 596, badgeY, 208, 62, COLORS.readoutFill, weapon.color, weapon.color, { alpha: 0.90, raised: false });
    cmds.push({ id: 'lobby-arm-well', kind: 'rect', x: 520, y: badgeY, w: 42, h: 42, fill: COLORS.well, radius: 0 });
    cmds.push({ id: 'lobby-arm-ico', kind: 'image', x: 520, y: badgeY, w: 38, h: 38, asset: weapon.asset });
    const weaponTag = overview.equippedWeaponAwaken > 0
        ? `${weapon.name} 觉${overview.equippedWeaponAwaken} LV.${overview.equippedWeaponLevel}`
        : `${weapon.name} LV.${overview.equippedWeaponLevel}`;
    text(cmds, 'lobby-arm-lbl', 620, badgeY - 13, weaponTag, 14, overview.equippedWeaponAwaken > 0 ? COLORS.awakenBright : weapon.color);
    shadowText(cmds, 'lobby-arm-val', 620, badgeY + 12, `火力 ×${overview.damageMul.toFixed(2)}`, 20, COLORS.ink);

    // Lightweight foldable pre-battle info bar (collapsed by default; expands upward above CTA)
    if (!infoOpen) {
        const foldHot = isHot(hover, 360, m.barY, m.barW, m.barH);
        const foldY = foldHot ? m.barY - 1 : m.barY;
        framePlaque(
            cmds,
            'lobby-fold-bar',
            360,
            foldY,
            foldHot ? m.barW + 4 : m.barW,
            m.barH,
            foldHot ? COLORS.btnHover : '#133044',
            foldHot ? COLORS.brightGold : canUpgrade ? COLORS.gold : COLORS.btnBorder,
            foldHot ? COLORS.ctaHi : canUpgrade ? COLORS.brightGold : COLORS.btnHi,
            { raised: true, lip: '#091a26', lipHeight: 4 },
        );
        pushIcon(
            cmds,
            'lobby-fold-ico',
            canUpgrade ? 'talent' : 'visa',
            360 - m.barW * 0.5 + 28,
            foldY,
            canUpgrade ? COLORS.brightGold : COLORS.cyanBright,
            2.0,
        );
        const summary = canUpgrade
            ? `充能 ${meta.visaCharge}/${VISA_CHARGE_MAX} · 倍率 ×${overview.riceMultiplier.toFixed(2)} · 可强化`
            : `保底充能 ${meta.visaCharge}/${VISA_CHARGE_MAX} · 米饭倍率 ×${overview.riceMultiplier.toFixed(2)}`;
        text(cmds, 'lobby-fold-txt', 340, foldY, summary, 15, canUpgrade ? COLORS.brightGold : COLORS.muted);
        text(
            cmds,
            'lobby-fold-cue',
            360 + m.barW * 0.5 - 46,
            foldY,
            '展开 ▴',
            15,
            foldHot || canUpgrade ? COLORS.brightGold : COLORS.cyanBright,
        );
        hits.push({
            id: 'toggle-lobby-info',
            x0: 360 - m.barW * 0.5 - 2,
            x1: 360 + m.barW * 0.5 + 2,
            y0: m.barY - m.barH * 0.5 - 2,
            y1: m.barY + m.barH * 0.5 + 2,
        });
    } else {
        framePlaque(
            cmds,
            'lobby-drawer-bg',
            360,
            m.drawerY,
            648,
            m.drawerH,
            '#0b1b29',
            COLORS.cyan,
            COLORS.cyanBright,
            { alpha: 0.96, raised: false, rivets: true },
        );

        const foldHot = isHot(hover, 284, m.hdrY, 464, m.hdrH);
        const hdrDrawY = foldHot ? m.hdrY - 1 : m.hdrY;
        framePlaque(
            cmds,
            'lobby-fold-open',
            284,
            hdrDrawY,
            464,
            m.hdrH,
            foldHot ? COLORS.btnHover : COLORS.activeFill,
            foldHot ? COLORS.brightGold : COLORS.cyanBright,
            COLORS.ctaHi,
            { raised: true, lip: COLORS.activeLip, lipHeight: 4 },
        );
        pushIcon(cmds, 'lobby-fold-open-ico', 'visa', 82, hdrDrawY, COLORS.cyanBright, 2.0);
        shadowText(cmds, 'lobby-fold-open-txt', 252, hdrDrawY, '战前情报 · 充能与推荐目标', 16, COLORS.ink);
        text(cmds, 'lobby-fold-open-cue', 470, hdrDrawY, '收起 ▾', 15, COLORS.brightGold);
        hits.push({
            id: 'toggle-lobby-info',
            x0: 50,
            x1: 518,
            y0: m.hdrY - m.hdrH * 0.5 - 2,
            y1: m.hdrY + m.hdrH * 0.5 + 2,
        });

        button(
            cmds,
            hits,
            hover,
            'help',
            600,
            m.hdrY,
            '指南',
            136,
            m.hdrH,
            COLORS.btnFill,
            COLORS.btnBorder,
            16,
            { icon: 'book', iconColor: COLORS.cyanBright, lipHeight: 4, pad: 2, rivets: false },
        );

        // Recessed VISA pity charge & rice multiplier bar
        framePlaque(cmds, 'lobby-charge', 360, m.chargeY, 616, m.chargeH, COLORS.readoutFill, COLORS.readoutBorder, COLORS.cyan, { raised: false });
        text(cmds, 'lobby-charge-txt', 148, m.chargeY, `保底充能 ${meta.visaCharge}/${VISA_CHARGE_MAX}`, 15, COLORS.cyanBright);
        segmentedBar(cmds, 'lobby-charge-bar', 326, m.chargeY, 132, 16, meta.visaCharge, VISA_CHARGE_MAX, COLORS.cyanBright);
        const yieldTxt = meta.activeAffixes.length > 0
            ? `倍率 ×${overview.riceMultiplier.toFixed(2)} (${meta.activeAffixes.length}词条)`
            : `米饭倍率 ×${overview.riceMultiplier.toFixed(2)}`;
        text(cmds, 'lobby-yield-txt', 536, m.chargeY, yieldTxt, 15, COLORS.brightGold);

        // Raised Goal Action Button
        const goalHot = isHot(hover, 360, m.goalY, 616, m.goalH);
        const goalDrawY = goalHot ? m.goalY - 1 : m.goalY;
        framePlaque(
            cmds,
            'lobby-goal',
            360,
            goalDrawY,
            616,
            m.goalH,
            goalHot ? COLORS.btnHover : '#183c54',
            goalHot ? COLORS.ctaBorder : COLORS.gold,
            COLORS.brightGold,
            { raised: true, lip: '#0b202e', lipHeight: 4 },
        );
        pushIcon(cmds, 'lobby-goal-ico', 'talent', 78, goalDrawY, COLORS.brightGold, 2.1);
        shadowText(cmds, 'lobby-goal-txt', 344, goalDrawY, `推荐目标：${goal.text}`, 16, COLORS.brightGold);
        text(cmds, 'lobby-goal-go', 628, goalDrawY, '前往 ▸', 15, COLORS.cyanBright);
        hits.push({
            id: 'quick-upgrade',
            x0: 50,
            x1: 670,
            y0: m.goalY - m.goalH * 0.5 - 2,
            y1: m.goalY + m.goalH * 0.5 + 2,
        });
    }

    // Hero CTA — radiant golden-amber 3D raised plaque anchored cleanly above bottomNav
    button(
        cmds,
        hits,
        hover,
        'start-flow',
        360,
        m.ctaY,
        '开始战斗',
        m.ctaW,
        m.ctaH,
        COLORS.ctaFill,
        COLORS.ctaBorder,
        Math.round(lerp(28, 36, t)),
        {
            border: COLORS.ctaBorder,
            hi: COLORS.ctaHi,
            lip: COLORS.ctaLip,
            lipHeight: 6,
            icon: 'play',
            iconColor: COLORS.ctaHi,
            sub: `选出发祝福 · 挑战第 ${stage.id} 关 (${stage.duration}s)`,
            subColor: COLORS.ctaHi,
            pad: 3,
        },
    );
}

