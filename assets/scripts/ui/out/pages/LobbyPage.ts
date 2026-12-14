import type { DrawCommand } from '../../combat/ZombieGatePresentation';
import {
    SIDEBAR_DAILY_RICE_BONUS, VISA_CHARGE_MAX,
    computeMetaOverview, computeNextGoalHint, getArmoryDef, getDailyChallengeSpec, getHeroDef,
    getStageDef, type MetaSave,
} from '../../../meta/index';
import type { OutOfMatchHit, OutOfMatchState } from '../OutOfMatchTypes';
import { getSafeAreaInsets, type SafeAreaInsets } from '../../SafeArea';
import { UI_THEME } from '../../UiTheme';
import {
    COLORS, CYBER, button, framePlaque, hasAffordableGoal, isHot, lerp, lobbyDeckMetrics,
    pushIcon, raritySlot, segmentedBar, shadowText, stationHeader, text,
} from '../OutOfMatchWidgets';

/**
 * My Heroes Tactile Orange-Gold Launch CTA (`开始战斗`):
 * Solid warm amber-gold 9-slice pixel button with soft pulsing radial golden glow,
 * crisp multi-color play crest, all-around black-outlined hero typography, and zero glitch noise.
 */
function drawCyberLaunchCta(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    cx: number,
    cy: number,
    hitW: number,
    hitH: number,
    titleSize: number,
    subText: string,
    clock: number,
) {
    const hot = isHot(hover, cx, cy, hitW + 12, hitH + 6);
    const pulse = 0.5 + 0.5 * Math.sin(clock * 3.4);
    const drawY = Math.round(hot ? cy - 2 : cy);
    const bw = Math.round(hitW + (hot ? 8 : 0));
    const bh = Math.round(hitH + (hot ? 4 : 0));

    // Soft pulsing warm golden radial aura behind main CTA
    cmds.push({
        id: 'cta-aura-gold',
        kind: 'image',
        asset: 'ui-glow-radial',
        x: cx,
        y: drawY + 2,
        w: bw + 88,
        h: bh + 66,
        tint: UI_THEME.brightGold,
        alpha: (hot ? 0.52 : 0.34) + pulse * 0.10,
    });

    // Solid orange-gold 9-slice rounded-pixel button body
    cmds.push({
        id: 'btn-start-flow-body',
        kind: 'image',
        asset: hot ? 'ui-btn-cta-hot' : 'ui-btn-cta',
        x: cx,
        y: drawY,
        w: bw,
        h: bh,
    });

    // Subtle flanking golden diamond sparks
    const sparkOff = Math.round(bw * 0.5 - 32);
    const sparkS = 8 + Math.round(pulse * 2);
    cmds.push(
        { id: 'cta-spark-l', kind: 'ellipse', x: cx - sparkOff, y: drawY - 2, w: sparkS, h: sparkS, fill: UI_THEME.ctaHi, alpha: 0.72 + pulse * 0.24 },
        { id: 'cta-spark-r', kind: 'ellipse', x: cx + sparkOff, y: drawY - 2, w: sparkS, h: sparkS, fill: UI_THEME.ctaHi, alpha: 0.72 + pulse * 0.24 },
    );

    // Multi-color pixel play crest tucked beside hero title
    pushIcon(cmds, 'btn-start-flow-ico', 'play', cx - Math.round(titleSize * 3.15), drawY - 10, UI_THEME.ink, titleSize >= 32 ? 2.8 : 2.4);

    // Crisp all-around black-outlined hero typography
    cmds.push({
        id: 'btn-start-flow-txt',
        kind: 'text',
        x: cx + 10,
        y: drawY - 10,
        text: '开始战斗',
        size: titleSize,
        bold: true,
        fill: UI_THEME.ink,
        outline: UI_THEME.inkBlack,
        outlineWidth: 3.5,
    });

    text(
        cmds,
        'btn-start-flow-sub',
        cx,
        drawY + Math.round(bh * 0.24),
        subText,
        Math.max(13, Math.round(titleSize * 0.44)),
        UI_THEME.ctaHi,
    );

    hits.push({
        id: 'start-flow',
        x0: cx - hitW * 0.5 - 3,
        x1: cx + hitW * 0.5 + 3,
        y0: cy - hitH * 0.5 - 3,
        y1: cy + hitH * 0.5 + 3,
    });
}

export function lobbyPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    infoOpen: boolean,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
    clock = 0,
    state?: OutOfMatchState,
) {
    const stage = getStageDef(meta.selectedStage);
    const hero = getHeroDef(meta.selectedHero);
    const weapon = getArmoryDef(meta.equippedWeapon);
    const overview = computeMetaOverview(meta);
    const goal = computeNextGoalHint(meta);
    const canUpgrade = hasAffordableGoal(meta);
    const dailySpec = getDailyChallengeSpec(meta);
    const trialWeapon = state?.trialWeaponId ? getArmoryDef(state.trialWeaponId) : null;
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

    // Break-the-frame circular hero & weapon medallions with sleek twilight telemetry capsules
    const badgeY = safe.top + Math.round(lerp(220, 226, t));
    cmds.push({
        id: 'lobby-squad-badge',
        kind: 'image',
        asset: 'ui-panel-readout',
        x: 146,
        y: badgeY,
        w: 174,
        h: 48,
        alpha: 0.92,
    });
    raritySlot(cmds, 'lobby-squad-well', 52, badgeY, 52, 52, hero.accent);
    cmds.push({ id: 'lobby-squad-ico', kind: 'image', x: 52, y: badgeY, w: 40, h: 40, asset: hero.asset });
    const heroTag = overview.selectedHeroAwaken > 0
        ? `${hero.name} 觉${overview.selectedHeroAwaken} LV.${overview.selectedHeroLevel}`
        : `${hero.name} LV.${overview.selectedHeroLevel}`;
    text(cmds, 'lobby-squad-lbl', 148, badgeY - 11, heroTag, 13, overview.selectedHeroAwaken > 0 ? COLORS.awakenBright : hero.accent);
    shadowText(cmds, 'lobby-squad-val', 148, badgeY + 10, `开局 ${overview.initialUnits} / ${overview.maxUnits}`, 18, COLORS.ink);

    cmds.push({
        id: 'lobby-arm-badge',
        kind: 'image',
        asset: 'ui-panel-readout',
        x: 594,
        y: badgeY,
        w: 174,
        h: 48,
        alpha: 0.92,
    });
    raritySlot(cmds, 'lobby-arm-well', 508, badgeY, 52, 52, weapon.color);
    cmds.push({ id: 'lobby-arm-ico', kind: 'image', x: 508, y: badgeY, w: 40, h: 40, asset: weapon.asset });
    const weaponTag = trialWeapon
        ? `试用:${trialWeapon.name} LV.5`
        : overview.equippedWeaponAwaken > 0
            ? `${weapon.name} 觉${overview.equippedWeaponAwaken} LV.${overview.equippedWeaponLevel}`
            : `${weapon.name} LV.${overview.equippedWeaponLevel}`;
    text(cmds, 'lobby-arm-lbl', 604, badgeY - 11, weaponTag, 13, trialWeapon ? COLORS.brightGold : overview.equippedWeaponAwaken > 0 ? COLORS.awakenBright : weapon.color);
    shadowText(cmds, 'lobby-arm-val', 604, badgeY + 10, `火力 ×${overview.damageMul.toFixed(2)}`, 19, COLORS.ink);

    // Left-edge Daily Challenge fair-play entry button (keeps center 3D showcase & right CustomAd zone clear)
    const dailyY = badgeY + 66;
    const dailyCanPlay = dailySpec.freeAttemptsLeft > 0;
    const dailySub = dailySpec.clearedToday
        ? `今日已通 · 余${dailySpec.freeAttemptsLeft}次`
        : state?.dailyChallengerScore
            ? `好友擂台 ${state.dailyChallengerScore}分`
            : `首通+2核 · 余${dailySpec.freeAttemptsLeft}/${dailySpec.maxFreeAttempts}`;
    button(
        cmds,
        hits,
        hover,
        'start-daily-challenge',
        122,
        dailyY,
        '每日同图挑战',
        196,
        52,
        dailyCanPlay ? COLORS.activeFill : COLORS.disabledFill,
        dailySpec.clearedToday ? COLORS.goodBorder : dailyCanPlay ? CYBER.cyan : COLORS.disabledBorder,
        16,
        {
            sub: dailySub,
            subColor: dailySpec.clearedToday ? COLORS.goodBright : COLORS.brightGold,
            hi: CYBER.cyan,
            lip: dailyCanPlay ? COLORS.activeLip : COLORS.disabledLip,
            lipHeight: 4,
            pad: 2,
            rivets: false,
        },
    );

    // Optional WeChat sidebar / recent-list revisit daily airdrop (+120 rice)
    if (state?.sidebarBonusAvailable) {
        const sbY = dailyY + 58;
        button(
            cmds,
            hits,
            hover,
            'claim-sidebar-bonus',
            122,
            sbY,
            `复访空投 +${SIDEBAR_DAILY_RICE_BONUS}米`,
            196,
            44,
            COLORS.ctaFill,
            COLORS.brightGold,
            15,
            {
                icon: 'rice',
                iconColor: COLORS.ctaHi,
                hi: COLORS.ctaHi,
                lip: COLORS.ctaLip,
                lipHeight: 4,
                pad: 2,
                rivets: false,
            },
        );
    }

    // Lightweight foldable pre-battle dungeon intel bar (collapsed by default; expands upward above CTA)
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
            foldHot ? COLORS.btnHover : COLORS.navy,
            foldHot ? COLORS.brightGold : canUpgrade ? COLORS.gold : COLORS.readoutBorder,
            foldHot ? COLORS.ctaHi : canUpgrade ? COLORS.brightGold : COLORS.btnHi,
            { raised: true, lip: COLORS.btnLip, lipHeight: 4 },
        );
        pushIcon(
            cmds,
            'lobby-fold-ico',
            canUpgrade ? 'talent' : 'visa',
            360 - m.barW * 0.5 + 28,
            foldY,
            canUpgrade ? COLORS.brightGold : COLORS.cyanBright,
            2.1,
        );
        const summary = canUpgrade
            ? `充能 ${meta.visaCharge}/${VISA_CHARGE_MAX} · 倍率 ×${overview.riceMultiplier.toFixed(2)} · 可强化`
            : `保底充能 ${meta.visaCharge}/${VISA_CHARGE_MAX} · 米饭倍率 ×${overview.riceMultiplier.toFixed(2)}`;
        text(cmds, 'lobby-fold-txt', 340, foldY, summary, 15, canUpgrade ? COLORS.brightGold : COLORS.cream);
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
            COLORS.navy,
            COLORS.arcane,
            COLORS.arcaneBright,
            { raised: false },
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
            { raised: true, lip: COLORS.activeLip, lipHeight: 4, pixelDots: true },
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
        framePlaque(cmds, 'lobby-charge', 360, m.chargeY, 616, m.chargeH, COLORS.readoutFill, COLORS.readoutBorder, COLORS.arcaneBright, { raised: false });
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
            goalHot ? COLORS.btnHover : COLORS.btnFill,
            goalHot ? COLORS.ctaBorder : COLORS.gold,
            COLORS.brightGold,
            { raised: true, lip: COLORS.btnLip, lipHeight: 4, pixelDots: true },
        );
        pushIcon(cmds, 'lobby-goal-ico', 'talent', 78, goalDrawY, COLORS.brightGold, 2.2);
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

    // Solid Orange-Gold My Heroes Launch CTA anchored cleanly above bottomNav
    const ctaSub = trialWeapon
        ? `满阶试用「${trialWeapon.name}」· 第 ${stage.id} 关 (${stage.duration}s)`
        : `选出发祝福 · 挑战第 ${stage.id} 关 (${stage.duration}s)`;
    drawCyberLaunchCta(
        cmds,
        hits,
        hover,
        360,
        m.ctaY,
        m.ctaW,
        m.ctaH,
        Math.round(lerp(28, 34, t)),
        ctaSub,
        clock,
    );
}

