import type { DrawCommand } from '../../combat/ZombieGatePresentation';
import {
    ACHIEVEMENT_DEFS, ARMORY_DEFS, BLESSING_DEFS, BLESSING_REROLL_RICE,
    HEAT_AFFIX_DEFS, HERO_DEFS, SIDEBAR_DAILY_RICE_BONUS, STAGES_PER_CHAPTER, TALENT_DEFS, VISA_CHARGE_MAX,
    computeMetaOverview, computeNextGoalHint, getArmoryDef, getDailyChallengeSpec, getHeroDef,
    getMaxUnlockedStage, getStageChapterList, getStageDef, getStageTheme,
    getTalentUpgradeCost, getWeaponLevel, getWeaponLevelMuls, getWeaponUpgradeCost,
    isStageCleared, isStageUnlocked, isWeaponUnlocked,
    type MetaSave,
} from '../../../meta/index';
import { OUT_UI, type OutOfMatchHit, type OutOfMatchState } from '../OutOfMatchTypes';
import { getSafeAreaInsets, type SafeAreaInsets } from '../../SafeArea';
import {
    PX_OUTLINE, PX_SHADOW, appendPixelChevron, pushCyberPixelPlate,
} from '../../CyberPixelPrimitives';
import {
    COLORS, CYBER, GUN_ICONS, TALENT_ICON_MAP, button, extraH, framePlaque,
    hasAffordableGoal, heroDeckMetrics, heroShowcaseViewport, isHot, layoutT,
    lerp, lobbyDeckMetrics, pushIcon, raritySlot, segmentedBar, shadowText,
    stationHeader, text, weaponShowcaseViewport,
} from '../OutOfMatchWidgets';
/**
 * Emits coarse 4px pixel-stepped horizontal slices forming a symmetrical Cyberpunk Pixel Hex-Blade
 * (hard pixel-staircase spearhead, zero anti-aliased slopes) inside a single batched Graphics call.
 */
function pushPixelHexBladeSlices(
    target: DrawCommand[],
    idPrefix: string,
    cx: number,
    cy: number,
    w: number,
    h: number,
    p: number,
    fill: string,
) {
    const rw = Math.round(w / p) * p;
    const rh = Math.max(p * 4, Math.round(h / p) * p);
    const rows = Math.max(4, Math.round(rh / p));
    const halfRows = rows * 0.5;
    const y0 = Math.round(cy - rh * 0.5);
    const maxTrim = Math.min(Math.floor(rows * 0.5) * p, Math.floor(rw * 0.28 / p) * p);
    let idx = 0;
    for (let r = 0; r < rows; r++) {
        const distFromMid = Math.abs((r + 0.5) - halfRows);
        const stepTrim = Math.round((distFromMid / Math.max(1, halfRows)) * (maxTrim / p)) * p;
        const sw = Math.max(p * 4, rw - stepTrim * 2);
        target.push({
            id: `${idPrefix}-s${idx++}`,
            kind: 'rect',
            x: cx,
            y: y0 + r * p + p * 0.5,
            w: sw,
            h: p,
            fill,
            radius: 0,
        });
    }
}

/**
 * Emits stepped-pixel dual-tone neon border for the Hex-Blade (top half cyan, bottom half gold).
 */
function pushPixelHexBladeBorder(
    target: DrawCommand[],
    idPrefix: string,
    cx: number,
    cy: number,
    w: number,
    h: number,
    p: number,
    topColor: string,
    botColor: string,
) {
    const rw = Math.round(w / p) * p;
    const rh = Math.max(p * 4, Math.round(h / p) * p);
    const rows = Math.max(4, Math.round(rh / p));
    const halfRows = rows * 0.5;
    const y0 = Math.round(cy - rh * 0.5);
    const maxTrim = Math.min(Math.floor(rows * 0.5) * p, Math.floor(rw * 0.28 / p) * p);
    for (let r = 0; r < rows; r++) {
        const col = r < halfRows ? topColor : botColor;
        const distFromMid = Math.abs((r + 0.5) - halfRows);
        const stepTrim = Math.round((distFromMid / Math.max(1, halfRows)) * (maxTrim / p)) * p;
        const sw = Math.max(p * 4, rw - stepTrim * 2);
        const ry = y0 + r * p + p * 0.5;
        if (r === 0 || r === rows - 1) {
            target.push({ id: `${idPrefix}-cap${r}`, kind: 'rect', x: cx, y: ry, w: sw, h: p, fill: col, radius: 0 });
        } else {
            const prevDist = Math.abs((r - 0.5) - halfRows);
            const prevTrim = Math.round((prevDist / Math.max(1, halfRows)) * (maxTrim / p)) * p;
            const edgeW = Math.max(p, Math.abs(stepTrim - prevTrim) + p);
            const xL = Math.round(cx - sw * 0.5);
            const xR = Math.round(cx + sw * 0.5);
            target.push(
                { id: `${idPrefix}-el${r}`, kind: 'rect', x: xL + edgeW * 0.5, y: ry, w: edgeW, h: p, fill: col, radius: 0 },
                { id: `${idPrefix}-er${r}`, kind: 'rect', x: xR - edgeW * 0.5, y: ry, w: edgeW, h: p, fill: col, radius: 0 },
            );
        }
    }
}

/**
 * Dramatic Cyberpunk Pixel-Art Overdrive Hex-Reactor Launch CTA (`开始战斗`):
 * Coarse 4px pixel-stepped spearhead cartridge with hard black pixel outline,
 * 3D tactile arcade lip, dual-tone stepped cyan ⇄ gold neon rim, pixel mecha wing-blades,
 * pulsing pixel-block kinetic chevrons (`>` / `<`), and chromatic-split pixel typography.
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
    const hot = isHot(hover, cx, cy, hitW + 18, hitH + 8);
    const pulse = 0.5 + 0.5 * Math.sin(clock * 3.4);
    const drawY = Math.round(hot ? cy - 2 : cy);
    const p = 4;

    const coreW = Math.round((Math.min(468, hitW - 36) + (hot ? 8 : 0)) / p) * p;
    const coreH = Math.round((hitH + (hot ? 4 : 0)) / p) * p;
    const xL = Math.round(cx - coreW * 0.5);
    const xR = Math.round(cx + coreW * 0.5);
    const y0 = Math.round(drawY - coreH * 0.5);
    const y1 = Math.round(drawY + coreH * 0.5);
    const lipH = 6;

    // 1. Crisp pixel-block energy glow behind the launcher (restrained so hex-blade & wing chevrons stay razor-sharp)
    cmds.push({
        id: 'cta-aura-wide',
        kind: 'rect',
        x: cx,
        y: drawY + 2,
        w: coreW - 24,
        h: coreH + 10,
        fill: CYBER.cyan,
        alpha: (hot ? 0.14 : 0.08) + pulse * 0.04,
        radius: 0,
    });
    cmds.push({
        id: 'cta-aura-gold',
        kind: 'rect',
        x: cx,
        y: drawY + 4,
        w: Math.round(coreW * 0.68),
        h: coreH + 16,
        fill: CYBER.gold,
        alpha: (hot ? 0.16 : 0.09) + pulse * 0.04,
        radius: 0,
    });

    // 2. Single batched pixel-art Hex-Blade armor cartridge + pixel mecha wing blades
    const bodyCmds: DrawCommand[] = [];
    // Hard drop shadow + outer pixel outline + 3D arcade bottom lip
    pushPixelHexBladeSlices(bodyCmds, 'cta-sh', cx, drawY + lipH + p, coreW + p * 2, coreH + p * 2, p, PX_SHADOW);
    pushPixelHexBladeSlices(bodyCmds, 'cta-oll', cx, drawY + lipH, coreW + p * 2, coreH + p * 2, p, PX_OUTLINE);
    pushPixelHexBladeSlices(bodyCmds, 'cta-ol', cx, drawY, coreW + p * 2, coreH + p * 2, p, PX_OUTLINE);
    pushPixelHexBladeSlices(bodyCmds, 'cta-lip', cx, drawY + lipH, coreW, coreH, p, '#2b2c32');
    // Dual-tone stepped neon rim (top cyan / bottom gold)
    pushPixelHexBladeSlices(bodyCmds, 'cta-rim-bg', cx, drawY, coreW, coreH, p, hot ? '#585b64' : '#4a4c54');
    pushPixelHexBladeBorder(bodyCmds, 'cta-rim', cx, drawY, coreW, coreH, p, CYBER.cyan, CYBER.gold);
    // Clean neutral gunmetal reactor interior + warm gilded kinetic chamber
    pushPixelHexBladeSlices(bodyCmds, 'cta-core', cx, drawY, coreW - p * 4, coreH - p * 2, p, hot ? '#45474f' : '#383a41');
    pushPixelHexBladeSlices(bodyCmds, 'cta-gold-band', cx, drawY + p, coreW - p * 18, coreH - p * 7, p, hot ? '#6e5724' : '#59451b');

    // Top inner pixel specular laser bar + bottom 3-block telemetry strip
    const flatW = Math.max(140, coreW - Math.round(coreH * 1.1) - 16);
    bodyCmds.push(
        { id: 'cta-top-laser', kind: 'rect', x: cx, y: y0 + p * 1.5, w: flatW, h: p, fill: COLORS.ctaHi, radius: 0 },
        { id: 'cta-bot-bar0', kind: 'rect', x: cx - 72, y: y1 - p * 2, w: 24, h: p, fill: CYBER.crimson, radius: 0 },
        { id: 'cta-bot-bar1', kind: 'rect', x: cx, y: y1 - p * 2, w: 100, h: p, fill: CYBER.gold, radius: 0 },
        { id: 'cta-bot-bar2', kind: 'rect', x: cx + 72, y: y1 - p * 2, w: 24, h: p, fill: CYBER.cyan, radius: 0 },
    );

    // Twin armed-lock crimson pixel LEDs at left & right spearhead prows
    bodyCmds.push(
        { id: 'cta-prow-l0', kind: 'rect', x: xL + 22, y: drawY, w: p * 2, h: p * 2, fill: CYBER.crimson, radius: 0 },
        { id: 'cta-prow-l1', kind: 'rect', x: xL + 34, y: drawY, w: p, h: p * 4, fill: CYBER.gold, radius: 0 },
        { id: 'cta-prow-r0', kind: 'rect', x: xR - 22, y: drawY, w: p * 2, h: p * 2, fill: CYBER.crimson, radius: 0 },
        { id: 'cta-prow-r1', kind: 'rect', x: xR - 34, y: drawY, w: p, h: p * 4, fill: CYBER.gold, radius: 0 },
    );

    // Detached stepped pixel mecha wing-blades flanking left & right prows (zero diagonal lines!)
    const wingGap = hot ? 16 : 12;
    const wingSteps = 5;
    appendPixelChevron(bodyCmds, 'cta-wl-ol', xL - wingGap - 4, drawY, -1, wingSteps, p, PX_OUTLINE);
    appendPixelChevron(bodyCmds, 'cta-wl', xL - wingGap, drawY, -1, wingSteps, p, CYBER.gold);
    bodyCmds.push({ id: 'cta-wl-tail', kind: 'rect', x: xL - wingGap - 22, y: drawY, w: 28, h: p, fill: CYBER.crimson, radius: 0 });
    appendPixelChevron(bodyCmds, 'cta-wr-ol', xR + wingGap + 4, drawY, 1, wingSteps, p, PX_OUTLINE);
    appendPixelChevron(bodyCmds, 'cta-wr', xR + wingGap, drawY, 1, wingSteps, p, CYBER.gold);
    bodyCmds.push({ id: 'cta-wr-tail', kind: 'rect', x: xR + wingGap + 22, y: drawY, w: 28, h: p, fill: CYBER.crimson, radius: 0 });

    cmds.push({
        id: 'btn-start-flow-body',
        kind: 'graphicsBatch',
        fill: `cyber-px-cta:${cx}:${drawY}:${coreW}:${coreH}:${hot ? 1 : 0}`,
        graphicsCommands: bodyCmds,
    });

    // Crisp pixel scanline strips across reactor face
    cmds.push({ id: 'cta-scan0', kind: 'rect', x: cx, y: drawY - 12, w: coreW - 64, h: 2, fill: CYBER.cyan, alpha: 0.14, radius: 0 });
    cmds.push({ id: 'cta-scan1', kind: 'rect', x: cx, y: drawY + 14, w: coreW - 64, h: 2, fill: CYBER.gold, alpha: 0.14, radius: 0 });

    // 3. Animated stepped pixel kinetic chevrons pulsing inward (`>` / `<` pixel sprites)
    const activeChev = Math.floor(clock * 4.5) % 3;
    for (let k = 0; k < 3; k++) {
        const chOff = wingGap + 18 + k * 14;
        const lit = k === activeChev;
        const col = lit ? '#ffffff' : k === 0 ? CYBER.cyan : k === 1 ? CYBER.gold : CYBER.crimson;
        const chevCmds: DrawCommand[] = [];
        appendPixelChevron(chevCmds, `cta-chl-${k}`, xL - chOff, drawY, 1, 3 - Math.min(1, k), p, col);
        appendPixelChevron(chevCmds, `cta-chr-${k}`, xR + chOff, drawY, -1, 3 - Math.min(1, k), p, col);
        cmds.push({
            id: `cta-chev-${k}`,
            kind: 'graphicsBatch',
            fill: `chev:${k}:${lit ? 1 : 0}:${drawY}`,
            graphicsCommands: chevCmds,
        });
    }

    // Glowing pixel prow blooms
    cmds.push({ id: 'cta-prow-gl-l', kind: 'rect', x: xL + 22, y: drawY, w: 16, h: 16, fill: CYBER.crimson, alpha: 0.26 + pulse * 0.16, radius: 0 });
    cmds.push({ id: 'cta-prow-gl-r', kind: 'rect', x: xR - 22, y: drawY, w: 16, h: 16, fill: CYBER.crimson, alpha: 0.26 + pulse * 0.16, radius: 0 });

    // 4. Chromatic Pixel-Split Hero Typography (`开始战斗`) + Mission Telemetry
    const titleY = drawY - 8;
    cmds.push({ id: 'btn-start-flow-glc-r', kind: 'text', x: cx - 3, y: titleY, text: '开始战斗', size: titleSize, bold: true, fill: CYBER.crimson, alpha: 0.68 });
    cmds.push({ id: 'btn-start-flow-glc-c', kind: 'text', x: cx + 3, y: titleY, text: '开始战斗', size: titleSize, bold: true, fill: CYBER.cyan, alpha: 0.78 });
    cmds.push({ id: 'btn-start-flow-sh', kind: 'text', x: cx + 2, y: titleY + 3, text: '开始战斗', size: titleSize, bold: true, fill: PX_OUTLINE });
    cmds.push({ id: 'btn-start-flow-txt', kind: 'text', x: cx, y: titleY, text: '开始战斗', size: titleSize, bold: true, fill: '#fff8e1' });

    text(cmds, 'btn-start-flow-sub', cx, drawY + 21, subText, Math.max(13, Math.round(titleSize * 0.44)), hot ? CYBER.gold : COLORS.cyanBright);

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

    // Cyberpunk Pixel-Art corner hero & weapon octagonal medallions + stepped-pixel telemetry wings
    const badgeY = safe.top + Math.round(lerp(220, 226, t));
    pushCyberPixelPlate(cmds, 'lobby-squad-badge', {
        x: 146,
        y: badgeY,
        w: 172,
        h: 48,
        fill: CYBER.plateBg,
        rimTL: hero.accent,
        rimBR: CYBER.cyan,
        bezelColor: '#484a52',
        lipColor: '#202126',
        lipHeight: 3,
        pixel: 3,
        steps: 2,
    });
    raritySlot(cmds, 'lobby-squad-well', 52, badgeY, 50, 50, hero.accent, COLORS.well);
    cmds.push({ id: 'lobby-squad-ico', kind: 'image', x: 52, y: badgeY, w: 40, h: 40, asset: hero.asset });
    const heroTag = overview.selectedHeroAwaken > 0
        ? `${hero.name} 觉${overview.selectedHeroAwaken} LV.${overview.selectedHeroLevel}`
        : `${hero.name} LV.${overview.selectedHeroLevel}`;
    text(cmds, 'lobby-squad-lbl', 148, badgeY - 11, heroTag, 13, overview.selectedHeroAwaken > 0 ? COLORS.awakenBright : hero.accent);
    shadowText(cmds, 'lobby-squad-val', 148, badgeY + 10, `开局 ${overview.initialUnits} / ${overview.maxUnits}`, 18, COLORS.ink);

    pushCyberPixelPlate(cmds, 'lobby-arm-badge', {
        x: 594,
        y: badgeY,
        w: 172,
        h: 48,
        fill: CYBER.plateBg,
        rimTL: weapon.color,
        rimBR: CYBER.gold,
        bezelColor: '#484a52',
        lipColor: '#202126',
        lipHeight: 3,
        pixel: 3,
        steps: 2,
    });
    raritySlot(cmds, 'lobby-arm-well', 508, badgeY, 50, 50, weapon.color, COLORS.well);
    cmds.push({ id: 'lobby-arm-ico', kind: 'image', x: 508, y: badgeY, w: 40, h: 40, asset: weapon.asset });
    const weaponTag = trialWeapon
        ? `试用:${trialWeapon.name} LV.5`
        : overview.equippedWeaponAwaken > 0
            ? `${weapon.name} 觉${overview.equippedWeaponAwaken} LV.${overview.equippedWeaponLevel}`
            : `${weapon.name} LV.${overview.equippedWeaponLevel}`;
    text(cmds, 'lobby-arm-lbl', 604, badgeY - 11, weaponTag, 13, trialWeapon ? COLORS.brightGold : overview.equippedWeaponAwaken > 0 ? COLORS.awakenBright : weapon.color);
    shadowText(cmds, 'lobby-arm-val', 604, badgeY + 10, `火力 ×${overview.damageMul.toFixed(2)}`, 19, COLORS.ink);

    // Left-edge Daily Challenge fair-play entry pill (keeps center 3D showcase & right CustomAd zone clear)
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
            foldHot ? COLORS.btnHover : '#3a3b42',
            foldHot ? COLORS.brightGold : canUpgrade ? COLORS.gold : COLORS.btnBorder,
            foldHot ? COLORS.ctaHi : canUpgrade ? COLORS.brightGold : COLORS.btnHi,
            { raised: true, lip: '#222328', lipHeight: 4 },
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
            COLORS.navy,
            COLORS.arcane,
            COLORS.arcaneBright,
            { raised: false, rivets: true, rivetColor: COLORS.arcaneBright, soulFlames: true },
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
            goalHot ? COLORS.btnHover : '#3c3e45',
            goalHot ? COLORS.ctaBorder : COLORS.gold,
            COLORS.brightGold,
            { raised: true, lip: '#222328', lipHeight: 4 },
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

    // Dramatic Cyberpunk Overdrive Hex-Reactor Launch CTA anchored cleanly above bottomNav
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

