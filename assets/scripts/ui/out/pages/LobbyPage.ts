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
    COLORS, CYBER, GUN_ICONS, TALENT_ICON_MAP, button, extraH, framePlaque,
    hasAffordableGoal, heroDeckMetrics, heroShowcaseViewport, isHot, layoutT,
    lerp, lobbyDeckMetrics, pushIcon, raritySlot, segmentedBar, shadowText,
    stationHeader, text, weaponShowcaseViewport,
} from '../OutOfMatchWidgets';
/**
 * Emits horizontal 2px scan-slices forming a symmetrical double-pointed Cyber-Hexagon
 * (mecha spearhead silhouette, zero 90° box corners) inside a single batched Graphics call.
 */
function pushHexBladeSlices(
    target: DrawCommand[],
    idPrefix: string,
    cx: number,
    cy: number,
    w: number,
    h: number,
    tip: number,
    fill: string,
    step = 2,
) {
    const hh = h * 0.5;
    const t = Math.max(0, Math.min(tip, w * 0.36));
    let idx = 0;
    for (let dy = -hh; dy < hh; dy += step) {
        const sh = Math.min(step, hh - dy);
        const ym = dy + sh * 0.5;
        const u = Math.min(1, Math.abs(ym) / Math.max(1, hh));
        const sw = Math.max(4, w - 2 * t * u);
        target.push({
            id: `${idPrefix}-s${idx++}`,
            kind: 'rect',
            x: cx,
            y: cy + ym,
            w: sw,
            h: sh + 0.6,
            fill,
            radius: 0,
        });
    }
}

/**
 * Dramatic Cyberpunk Overdrive Hex-Reactor Launch CTA (`开始战斗`):
 * Replaces the plain rectangular block with a symmetrical pointed mecha hex-blade,
 * detached swept wing-thrusters, pulsing inward kinetic chevrons, glowing reactor bloom,
 * and chromatic-split neon typography.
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
    const drawY = hot ? cy - 2 : cy;

    // Symmetrical spearhead Cyber-Hexagon dimensions (zero rectangular corners!)
    const coreW = Math.round(Math.min(468, hitW - 36)) + (hot ? 8 : 0);
    const coreH = Math.round(hitH) + (hot ? 4 : 0);
    const tip = Math.round(coreH * 0.46);
    const xL = cx - coreW * 0.5;
    const xR = cx + coreW * 0.5;
    const y0 = drawY - coreH * 0.5;
    const y1 = drawY + coreH * 0.5;

    // 1. Wide pulsing plasma & arc-reactor holographic bloom behind the launcher
    cmds.push({
        id: 'cta-aura-wide',
        kind: 'ellipse',
        x: cx,
        y: drawY,
        w: coreW + 150,
        h: coreH + 22,
        fill: CYBER.cyan,
        alpha: (hot ? 0.22 : 0.12) + pulse * 0.06,
    });
    cmds.push({
        id: 'cta-aura-gold',
        kind: 'ellipse',
        x: cx,
        y: drawY + 2,
        w: Math.round(coreW * 0.78),
        h: coreH + 26,
        fill: CYBER.gold,
        alpha: (hot ? 0.24 : 0.14) + pulse * 0.06,
    });
    cmds.push({
        id: 'cta-aura-core',
        kind: 'ellipse',
        x: cx,
        y: drawY,
        w: Math.round(coreW * 0.44),
        h: Math.round(coreH * 0.78),
        fill: CYBER.crimson,
        alpha: (hot ? 0.16 : 0.09) + pulse * 0.05,
    });

    // 2. Single batched hex-blade armor body + internal cyber reactor layers & telemetry accents
    const bodyCmds: DrawCommand[] = [];
    // Deep drop shadow
    pushHexBladeSlices(bodyCmds, 'cta-sh', cx, drawY + 5, coreW + 6, coreH, tip + 2, COLORS.shadow, 3);
    // Outer energized rim bevel
    pushHexBladeSlices(bodyCmds, 'cta-rim', cx, drawY, coreW, coreH, tip, hot ? '#1c4f63' : '#123647', 2);
    // Deep obsidian reactor chamber interior
    pushHexBladeSlices(bodyCmds, 'cta-core', cx, drawY, coreW - 8, coreH - 8, Math.max(12, tip - 4), hot ? '#0e1d30' : '#08111f', 2);
    // Inner gilded kinetic energy chamber (centered narrower hex-band for rich visual depth)
    pushHexBladeSlices(bodyCmds, 'cta-gold-band', cx, drawY + 4, coreW - 64, coreH - 28, Math.max(10, tip - 12), hot ? '#2e2108' : '#1f1607', 2);

    // Top & bottom crisp laser core bars inside the hex frame
    const flatW = Math.max(140, coreW - tip * 2 - 22);
    bodyCmds.push(
        { id: 'cta-top-laser', kind: 'rect', x: cx, y: y0 + 5, w: flatW, h: 3, fill: CYBER.cyan, radius: 0 },
        { id: 'cta-bot-bar0', kind: 'rect', x: cx - 72, y: y1 - 7, w: 24, h: 3, fill: CYBER.crimson, radius: 0 },
        { id: 'cta-bot-bar1', kind: 'rect', x: cx, y: y1 - 7, w: 102, h: 3, fill: CYBER.gold, radius: 0 },
        { id: 'cta-bot-bar2', kind: 'rect', x: cx + 72, y: y1 - 7, w: 24, h: 3, fill: CYBER.cyan, radius: 0 },
    );

    // Twin armed-lock crimson LEDs at the left & right spearhead prows
    bodyCmds.push(
        { id: 'cta-prow-l0', kind: 'rect', x: xL + 16, y: drawY, w: 7, h: 7, fill: CYBER.crimson, radius: 0 },
        { id: 'cta-prow-l1', kind: 'rect', x: xL + 28, y: drawY, w: 5, h: 16, fill: CYBER.gold, radius: 0 },
        { id: 'cta-prow-r0', kind: 'rect', x: xR - 16, y: drawY, w: 7, h: 7, fill: CYBER.crimson, radius: 0 },
        { id: 'cta-prow-r1', kind: 'rect', x: xR - 28, y: drawY, w: 5, h: 16, fill: CYBER.gold, radius: 0 },
    );

    // Detached outer mecha winglet core pips (left & right flank thruster tips)
    const wingOut = hot ? 22 : 16;
    bodyCmds.push(
        { id: 'cta-wing-lp', kind: 'rect', x: xL - wingOut - 18, y: drawY, w: 6, h: 6, fill: CYBER.cyan, radius: 0 },
        { id: 'cta-wing-rp', kind: 'rect', x: xR + wingOut + 18, y: drawY, w: 6, h: 6, fill: CYBER.cyan, radius: 0 },
    );

    cmds.push({
        id: 'btn-start-flow-body',
        kind: 'graphicsBatch',
        fill: `cyber-cta:${cx}:${drawY}:${coreW}:${coreH}:${hot ? 1 : 0}`,
        graphicsCommands: bodyCmds,
    });

    // Subtle holographic scanlines across the reactor face
    cmds.push({ id: 'cta-scan0', kind: 'rect', x: cx, y: drawY - 12, w: coreW - 44, h: 1, fill: CYBER.cyan, alpha: 0.14 });
    cmds.push({ id: 'cta-scan1', kind: 'rect', x: cx, y: drawY + 14, w: coreW - 44, h: 1, fill: CYBER.gold, alpha: 0.14 });

    // 3. Razor-sharp dual-tone 6-edge vector neon hex-spearhead perimeter (Cyan Top ⇄ Gold Bottom)
    const lwOuter = hot ? 3 : 2.5;
    cmds.push({ id: 'cta-e-tl', kind: 'line', x: xL, y: drawY, x2: xL + tip, y2: y0, stroke: CYBER.cyan, line: lwOuter });
    cmds.push({ id: 'cta-e-t', kind: 'line', x: xL + tip, y: y0, x2: xR - tip, y2: y0, stroke: CYBER.cyan, line: lwOuter });
    cmds.push({ id: 'cta-e-tr', kind: 'line', x: xR - tip, y: y0, x2: xR, y2: drawY, stroke: CYBER.cyan, line: lwOuter });
    cmds.push({ id: 'cta-e-br', kind: 'line', x: xR, y: drawY, x2: xR - tip, y2: y1, stroke: CYBER.gold, line: lwOuter });
    cmds.push({ id: 'cta-e-b', kind: 'line', x: xR - tip, y: y1, x2: xL + tip, y2: y1, stroke: CYBER.gold, line: lwOuter });
    cmds.push({ id: 'cta-e-bl', kind: 'line', x: xL + tip, y: y1, x2: xL, y2: drawY, stroke: CYBER.gold, line: lwOuter });

    // 4. Detached Swept Mecha Wing-Blades + Pulsing Inward Kinetic Chevrons (››  ◆  ‹‹)
    const wingGap = hot ? 14 : 10;
    const wingH = Math.round(coreH * 0.40);
    const wingSlope = Math.round(wingH * 0.85);
    // Left outer wing blade
    cmds.push({ id: 'cta-wl-u', kind: 'line', x: xL - wingGap, y: drawY, x2: xL - wingGap + wingSlope, y2: drawY - wingH, stroke: CYBER.gold, line: 2.5, alpha: 0.92 });
    cmds.push({ id: 'cta-wl-d', kind: 'line', x: xL - wingGap, y: drawY, x2: xL - wingGap + wingSlope, y2: drawY + wingH, stroke: CYBER.cyan, line: 2.5, alpha: 0.92 });
    cmds.push({ id: 'cta-wl-tail', kind: 'line', x: xL - wingGap - 34, y: drawY, x2: xL - wingGap - 4, y2: drawY, stroke: CYBER.crimson, line: 2, alpha: 0.85 });
    // Right outer wing blade
    cmds.push({ id: 'cta-wr-u', kind: 'line', x: xR + wingGap, y: drawY, x2: xR + wingGap - wingSlope, y2: drawY - wingH, stroke: CYBER.gold, line: 2.5, alpha: 0.92 });
    cmds.push({ id: 'cta-wr-d', kind: 'line', x: xR + wingGap, y: drawY, x2: xR + wingGap - wingSlope, y2: drawY + wingH, stroke: CYBER.cyan, line: 2.5, alpha: 0.92 });
    cmds.push({ id: 'cta-wr-tail', kind: 'line', x: xR + wingGap + 4, y: drawY, x2: xR + wingGap + 34, y2: drawY, stroke: CYBER.crimson, line: 2, alpha: 0.85 });

    // Animated kinetic inward chevrons (3 on left pointing right, 3 on right pointing left)
    for (let k = 0; k < 3; k++) {
        const wave = 0.32 + 0.68 * (0.5 + 0.5 * Math.sin(clock * 6.2 - k * 1.15));
        const chOff = wingGap + 12 + k * 12;
        const chH = 14 - k * 2;
        const col = k === 0 ? CYBER.cyan : k === 1 ? CYBER.gold : CYBER.crimson;
        // Left chevron pointing inward (>)
        cmds.push({ id: `cta-chl-u${k}`, kind: 'line', x: xL - chOff - 8, y: drawY - chH, x2: xL - chOff, y2: drawY, stroke: col, line: 2, alpha: wave });
        cmds.push({ id: `cta-chl-d${k}`, kind: 'line', x: xL - chOff - 8, y: drawY + chH, x2: xL - chOff, y2: drawY, stroke: col, line: 2, alpha: wave });
        // Right chevron pointing inward (<)
        cmds.push({ id: `cta-chr-u${k}`, kind: 'line', x: xR + chOff + 8, y: drawY - chH, x2: xR + chOff, y2: drawY, stroke: col, line: 2, alpha: wave });
        cmds.push({ id: `cta-chr-d${k}`, kind: 'line', x: xR + chOff + 8, y: drawY + chH, x2: xR + chOff, y2: drawY, stroke: col, line: 2, alpha: wave });
    }

    // Glowing crimson prow blooms
    cmds.push({ id: 'cta-prow-gl-l', kind: 'ellipse', x: xL + 16, y: drawY, w: 18, h: 18, fill: CYBER.crimson, alpha: 0.28 + pulse * 0.18 });
    cmds.push({ id: 'cta-prow-gl-r', kind: 'ellipse', x: xR - 16, y: drawY, w: 18, h: 18, fill: CYBER.crimson, alpha: 0.28 + pulse * 0.18 });

    // 5. Chromatic-Split Hero Typography (`开始战斗`) + Glowing Mission Telemetry
    const titleY = drawY - 12;
    cmds.push({ id: 'btn-start-flow-glc-r', kind: 'text', x: cx - 2.5, y: titleY, text: '开始战斗', size: titleSize, bold: true, fill: CYBER.crimson, alpha: 0.62 });
    cmds.push({ id: 'btn-start-flow-glc-c', kind: 'text', x: cx + 2.5, y: titleY, text: '开始战斗', size: titleSize, bold: true, fill: CYBER.cyan, alpha: 0.72 });
    cmds.push({ id: 'btn-start-flow-sh', kind: 'text', x: cx + 1.5, y: titleY + 2.5, text: '开始战斗', size: titleSize, bold: true, fill: '#03060c' });
    cmds.push({ id: 'btn-start-flow-txt', kind: 'text', x: cx, y: titleY, text: '开始战斗', size: titleSize, bold: true, fill: '#fff8e1' });

    text(cmds, 'btn-start-flow-sub', cx, drawY + 19, subText, Math.max(13, Math.round(titleSize * 0.44)), hot ? CYBER.gold : COLORS.cyanBright);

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

    // Cyberpunk floating corner hero & weapon circular medallions + angular translucent telemetry ribbons
    const badgeY = safe.top + Math.round(lerp(220, 226, t));
    cmds.push({
        id: 'lobby-squad-badge', kind: 'rect',
        x: 136, y: badgeY, w: 188, h: 48,
        fill: CYBER.plateBg, stroke: CYBER.steel, line: 1, radius: 0, alpha: 0.78,
    });
    cmds.push({ id: 'lobby-squad-tl', kind: 'line', x: 76, y: badgeY - 24, x2: 230, y2: badgeY - 24, stroke: hero.accent, line: 1.5, alpha: 0.88 });
    cmds.push({ id: 'lobby-squad-br', kind: 'line', x: 230, y: badgeY + 14, x2: 220, y2: badgeY + 24, stroke: CYBER.cyan, line: 2 });
    cmds.push({ id: 'lobby-squad-bl', kind: 'line', x: 76, y: badgeY + 24, x2: 220, y2: badgeY + 24, stroke: CYBER.cyan, line: 1.5, alpha: 0.65 });
    raritySlot(cmds, 'lobby-squad-well', 52, badgeY, 50, 50, hero.accent, COLORS.well);
    cmds.push({ id: 'lobby-squad-ico', kind: 'image', x: 52, y: badgeY, w: 40, h: 40, asset: hero.asset });
    const heroTag = overview.selectedHeroAwaken > 0
        ? `${hero.name} 觉${overview.selectedHeroAwaken} LV.${overview.selectedHeroLevel}`
        : `${hero.name} LV.${overview.selectedHeroLevel}`;
    text(cmds, 'lobby-squad-lbl', 148, badgeY - 11, heroTag, 13, overview.selectedHeroAwaken > 0 ? COLORS.awakenBright : hero.accent);
    shadowText(cmds, 'lobby-squad-val', 148, badgeY + 10, `开局 ${overview.initialUnits} / ${overview.maxUnits}`, 18, COLORS.ink);

    cmds.push({
        id: 'lobby-arm-badge', kind: 'rect',
        x: 584, y: badgeY, w: 188, h: 48,
        fill: CYBER.plateBg, stroke: CYBER.steel, line: 1, radius: 0, alpha: 0.78,
    });
    cmds.push({ id: 'lobby-arm-tl', kind: 'line', x: 532, y: badgeY - 24, x2: 678, y2: badgeY - 24, stroke: weapon.color, line: 1.5, alpha: 0.88 });
    cmds.push({ id: 'lobby-arm-br', kind: 'line', x: 678, y: badgeY + 14, x2: 668, y2: badgeY + 24, stroke: CYBER.gold, line: 2 });
    cmds.push({ id: 'lobby-arm-bl', kind: 'line', x: 532, y: badgeY + 24, x2: 668, y2: badgeY + 24, stroke: CYBER.gold, line: 1.5, alpha: 0.65 });
    raritySlot(cmds, 'lobby-arm-well', 508, badgeY, 50, 50, weapon.color, COLORS.well);
    cmds.push({ id: 'lobby-arm-ico', kind: 'image', x: 508, y: badgeY, w: 40, h: 40, asset: weapon.asset });
    const weaponTag = overview.equippedWeaponAwaken > 0
        ? `${weapon.name} 觉${overview.equippedWeaponAwaken} LV.${overview.equippedWeaponLevel}`
        : `${weapon.name} LV.${overview.equippedWeaponLevel}`;
    text(cmds, 'lobby-arm-lbl', 604, badgeY - 11, weaponTag, 13, overview.equippedWeaponAwaken > 0 ? COLORS.awakenBright : weapon.color);
    shadowText(cmds, 'lobby-arm-val', 604, badgeY + 10, `火力 ×${overview.damageMul.toFixed(2)}`, 19, COLORS.ink);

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
            foldHot ? COLORS.btnHover : '#1a2130',
            foldHot ? COLORS.brightGold : canUpgrade ? COLORS.gold : COLORS.btnBorder,
            foldHot ? COLORS.ctaHi : canUpgrade ? COLORS.brightGold : COLORS.btnHi,
            { raised: true, lip: '#0c1018', lipHeight: 4 },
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
            goalHot ? COLORS.btnHover : '#1c2230',
            goalHot ? COLORS.ctaBorder : COLORS.gold,
            COLORS.brightGold,
            { raised: true, lip: '#0d1018', lipHeight: 4 },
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
    drawCyberLaunchCta(
        cmds,
        hits,
        hover,
        360,
        m.ctaY,
        m.ctaW,
        m.ctaH,
        Math.round(lerp(30, 38, t)),
        `选出发祝福 · 挑战第 ${stage.id} 关 (${stage.duration}s)`,
        clock,
    );
}

