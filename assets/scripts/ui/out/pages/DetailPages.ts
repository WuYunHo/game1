import type { DrawCommand } from '../../combat/ZombieGatePresentation';
import {
    ARMORY_DEFS, HERO_DEFS, HERO_LEVEL_DAMAGE_STEP, HERO_LEVEL_MAX_UNITS_STEP,
    HERO_LEVEL_RICE_PCT_STEP, WEAPON_AWAKEN_DAMAGE_STEP, WEAPON_AWAKEN_RANGE_STEP,
    computeMetaOverview, getArmoryDef, getHeroAwakenCost, getHeroAwakenLevel,
    getHeroDef, getHeroLevel, getHeroTotalBonuses, getHeroUpgradeCost,
    getWeaponAwakenBonuses, getWeaponAwakenCost, getWeaponAwakenLevel,
    getWeaponLevel, getWeaponLevelMuls, getWeaponUpgradeCost, isWeaponUnlocked,
    type MetaSave,
} from '../../../meta/index';
import type { OutOfMatchHit, OutOfMatchState } from '../OutOfMatchTypes';
import { getSafeAreaInsets, type SafeAreaInsets } from '../../SafeArea';
import { pushCyberPixelOctagon } from '../../CyberPixelPrimitives';
import {
    COLORS, CYBER, button, detailDeckMetrics, detailShowcaseViewport,
    framePlaque, lerp, pushCyberModalShell, sectionDivider, segmentedBar,
    shadowText, text,
} from '../OutOfMatchWidgets';

function drawDetailModalHeader(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    x0: number,
    x1: number,
    y0: number,
    cx: number,
    title: string,
    sub: string,
    accent: string,
    prevHitId: string,
    nextHitId: string,
) {
    // Align ◂, ▸, and top-right ✕ on the same clean baseline (y0 + 28)
    const btnY = y0 + 28;
    button(
        cmds,
        hits,
        hover,
        prevHitId,
        x0 + 34,
        btnY,
        '◂',
        40,
        40,
        COLORS.btnFill,
        COLORS.btnBorder,
        18,
        { lipHeight: 3, pad: 2, rivets: false, cmdId: `det-btn-${prevHitId}` },
    );
    button(
        cmds,
        hits,
        hover,
        nextHitId,
        x1 - 80,
        btnY,
        '▸',
        40,
        40,
        COLORS.btnFill,
        COLORS.btnBorder,
        18,
        { lipHeight: 3, pad: 2, rivets: false, cmdId: `det-btn-${nextHitId}` },
    );

    const titleX = cx - 18;
    cmds.push({ id: 'det-title-glc', kind: 'text', x: titleX + 2, y: y0 + 24, text: title, size: 24, bold: true, fill: CYBER.cyanMid, alpha: 0.45 });
    shadowText(cmds, 'det-title', titleX, y0 + 24, title, 24, CYBER.gold);
    text(cmds, 'det-sub', titleX, y0 + 48, sub, 13, '#a6dce8');
    cmds.push({
        id: 'det-hdr-line',
        kind: 'rect',
        x: Math.round((x0 + 66 + x1 - 110) * 0.5),
        y: y0 + 63,
        w: Math.max(40, (x1 - 110) - (x0 + 66)),
        h: 3,
        fill: accent,
        alpha: 0.80,
        radius: 0,
    });
}

function drawStatCard(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    label: string,
    value: string,
    accent: string,
    opts: { deltaText?: string; deltaColor?: string; rightNote?: string } = {},
) {
    framePlaque(
        cmds,
        id,
        x,
        y,
        w,
        h,
        COLORS.readoutFill,
        accent,
        accent,
        { alpha: 0.92, raised: false },
    );
    const leftX = Math.round(x - w * 0.5 + 18);
    const rightX = Math.round(x + w * 0.5 - 18);
    const topY = y - Math.round(h * 0.22);
    const botY = y + Math.round(h * 0.19);
    const valSize = h >= 100 ? 22 : 19;

    text(cmds, `${id}-lbl`, leftX, topY, label, 15, COLORS.muted, undefined, 'left');
    if (opts.deltaText) {
        text(cmds, `${id}-dlt`, rightX, topY, opts.deltaText, 13, opts.deltaColor ?? COLORS.goodBright, undefined, 'right');
    }
    shadowText(cmds, `${id}-val`, leftX, botY, value, valSize, accent, undefined, 'left');
    if (opts.rightNote) {
        text(cmds, `${id}-note`, rightX, botY + 2, opts.rightNote, 13, COLORS.dim, undefined, 'right');
    }
}

/**
 * Large floating Cyberpunk Hero Detail Modal:
 * - Roomy modal shell (up to 688×980) with top-right ✕ + mask click to close
 * - Left-Image / Right-Info split: unobstructed Hero showcase on the left, concise left-aligned info on the right
 * - Clean 2×2 stat cards, single-line next-level strip, and clear bottom action bar
 */
export function heroDetailPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    state: OutOfMatchState,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const hero = getHeroDef(state.previewHeroId ?? meta.selectedHero);
    const heroIdx = Math.max(0, HERO_DEFS.findIndex(item => item.id === hero.id));
    const isDeployed = hero.id === meta.selectedHero;
    const lv = getHeroLevel(meta, hero.id);
    const aw = getHeroAwakenLevel(meta, hero.id);
    const upCost = getHeroUpgradeCost(meta, hero.id);
    const awCost = getHeroAwakenCost(meta, hero.id);
    const maxed = upCost === null;
    const canUp = !maxed && upCost !== null && meta.rice >= upCost;
    const canAw = maxed && awCost !== null && meta.visaCores >= awCost;
    const bonuses = getHeroTotalBonuses(meta, hero.id);
    const overview = computeMetaOverview(meta, hero.id);
    const live3d = state.hasLive3dBackdrop === true;
    const clock = Number.isFinite(state.clock) ? (state.clock as number) : 0;

    const m = detailDeckMetrics(h, safe);
    const vp = detailShowcaseViewport(h, safe);
    const accent = aw > 0 ? COLORS.awakenBorder : hero.accent;
    const lvTag = aw > 0 ? `觉${aw} · LV.${lv}/${hero.maxLevel}` : `LV.${lv}/${hero.maxLevel}`;

    // 1. Large Cyberpunk Modal Shell
    const shell = pushCyberModalShell(
        cmds,
        hits,
        hover,
        'hdet-modal',
        'detail-back',
        m.panelW,
        m.panelH,
        h,
        safe,
        { border: accent, accent: CYBER.gold },
    );
    const cx = shell.cx;
    const innerW = m.innerW;

    drawDetailModalHeader(
        cmds,
        hits,
        hover,
        shell.x0,
        shell.x1,
        shell.y0,
        cx,
        hero.name,
        `${hero.role} · ${heroIdx + 1}/${HERO_DEFS.length}`,
        accent,
        'detail-prev-hero',
        'detail-next-hero',
    );

    // 2A. LEFT: Large Unobstructed Hero Showcase Chamber
    framePlaque(
        cmds,
        'hdet-chamber',
        vp.x,
        vp.y,
        vp.w,
        vp.h,
        '#292b32',
        accent,
        CYBER.cyan,
        { alpha: 0.95, raised: false },
    );
    if (live3d) {
        const octS = Math.min(324, vp.w - 22, vp.h - 40);
        const artS = Math.max(120, octS - 20);
        cmds.push({
            id: 'hdet-port-aura',
            kind: 'rect',
            x: vp.x,
            y: vp.y + Math.round(octS * 0.5) + 10,
            w: Math.round(octS * 0.68),
            h: 10,
            fill: accent,
            alpha: 0.28,
            radius: 0,
        });
        pushCyberPixelOctagon(cmds, 'hdet-port-ring', {
            x: vp.x,
            y: vp.y - 2,
            w: octS,
            h: octS,
            fill: '#353740',
            rim: accent,
            rimBR: CYBER.gold,
            hiColor: COLORS.ink,
            pixel: 4,
            steps: 3,
            glowColor: accent,
            glowAlpha: 0.18,
        });
        cmds.push({
            id: 'hdet-port-art',
            kind: 'image',
            x: vp.x,
            y: vp.y - 4,
            w: artS,
            h: artS,
            asset: hero.asset,
        });
    } else {
        cmds.push({
            id: 'hdet-port-aura',
            kind: 'rect',
            x: vp.x,
            y: vp.y1 - 40,
            w: Math.min(240, vp.w - 48),
            h: 24,
            fill: accent,
            alpha: 0.24,
            radius: 0,
        });
        text(cmds, 'hdet-vp-hint', vp.x, vp.y1 - 18, '拖动旋转', 12, COLORS.dim);
    }

    // 2B. RIGHT: Concise Left-Aligned Info Column
    const infoCx = Math.round((m.infoX0 + m.infoX1) * 0.5);
    const infoLeft = m.infoX0 + 16;
    const infoRight = m.infoX1 - 16;
    const rGap = Math.round(lerp(10, 14, m.dt));

    // Identity & Status Card
    const idH = Math.round(lerp(90, 110, m.dt));
    const idTop = m.stageTop;
    const idY = Math.round(idTop + idH * 0.5);
    framePlaque(
        cmds,
        'hdet-info-card',
        infoCx,
        idY,
        m.infoW,
        idH,
        COLORS.readoutFill,
        isDeployed ? COLORS.goodBorder : accent,
        accent,
        { alpha: 0.94, raised: false },
    );
    shadowText(cmds, 'hdet-name', infoLeft, idY - Math.round(idH * 0.22), hero.name, m.dt > 0.4 ? 26 : 23, COLORS.ink, undefined, 'left');
    shadowText(
        cmds,
        'hdet-status-txt',
        infoRight,
        idY - Math.round(idH * 0.22),
        isDeployed ? '已上阵 ✓' : '待命中',
        15,
        isDeployed ? COLORS.goodBright : COLORS.cyanBright,
        undefined,
        'right',
    );
    text(cmds, 'hdet-role-txt', infoLeft, idY + Math.round(idH * 0.23), hero.role, 15, hero.accent, undefined, 'left');
    text(cmds, 'hdet-lv-pill', infoRight, idY + Math.round(idH * 0.23), lvTag, 16, aw > 0 ? COLORS.awakenBright : COLORS.brightGold, undefined, 'right');

    // Progress Bar Card
    const progH = Math.round(lerp(60, 74, m.dt));
    const progTop = idTop + idH + rGap;
    const progY = Math.round(progTop + progH * 0.5);
    framePlaque(
        cmds,
        'hdet-prog-box',
        infoCx,
        progY,
        m.infoW,
        progH,
        COLORS.readoutFill,
        maxed ? COLORS.awakenBorder : hero.accent,
        maxed ? COLORS.awakenHi : hero.accent,
        { alpha: 0.94, raised: false },
    );
    const progTopY = progY - Math.round(progH * 0.22);
    const progBarY = progY + Math.round(progH * 0.22);
    text(
        cmds,
        'hdet-prog-lv',
        infoLeft,
        progTopY,
        aw > 0 ? `觉醒 ${aw} 阶` : '等级进度',
        14,
        aw > 0 ? COLORS.awakenBright : COLORS.muted,
        undefined,
        'left',
    );
    text(
        cmds,
        'hdet-prog-state',
        infoRight,
        progTopY,
        !maxed ? `LV.${lv}/${hero.maxLevel}` : awCost !== null ? '可觉醒' : '已满觉',
        14,
        maxed ? COLORS.awakenHi : COLORS.goodBright,
        undefined,
        'right',
    );
    segmentedBar(cmds, 'hdet-prog-bar', infoCx, progBarY, m.infoW - 32, 16, lv, hero.maxLevel, maxed ? COLORS.awakenBright : hero.accent);

    // Concise Trait & Awakening Card
    const passTop = progTop + progH + rGap;
    const passH = Math.max(118, m.heroSecBot - passTop);
    const passY = Math.round(passTop + passH * 0.5);
    framePlaque(
        cmds,
        'hdet-pass-box',
        infoCx,
        passY,
        m.infoW,
        passH,
        COLORS.readoutFill,
        maxed ? COLORS.awakenBorder : COLORS.gold,
        maxed ? COLORS.awakenHi : COLORS.brightGold,
        { alpha: 0.94, raised: false },
    );
    shadowText(cmds, 'hdet-pass-title', infoLeft, Math.round(passTop + passH * 0.20), hero.passiveTitle, 18, COLORS.brightGold, undefined, 'left');
    text(cmds, 'hdet-pass-desc', infoLeft, Math.round(passTop + passH * 0.42), hero.shortTrait, 15, COLORS.cream, undefined, 'left');
    cmds.push({
        id: 'hdet-pass-sep',
        kind: 'rect',
        x: infoCx,
        y: Math.round(passTop + passH * 0.58),
        w: m.infoW - 36,
        h: 2,
        fill: CYBER.divider,
        alpha: 0.75,
        radius: 0,
    });
    text(
        cmds,
        'hdet-pass-aw-lbl',
        infoLeft,
        Math.round(passTop + passH * 0.72),
        aw > 0 ? `觉醒 ${aw} 阶 · 每阶` : '满级觉醒',
        13,
        COLORS.muted,
        undefined,
        'left',
    );
    text(
        cmds,
        'hdet-pass-aw',
        infoLeft,
        Math.round(passTop + passH * 0.88),
        hero.awakenShortTrait,
        14,
        COLORS.awakenBright,
        undefined,
        'left',
    );

    // 3. Middle Section: Roomy 2x2 Stat Breakdown
    sectionDivider(cmds, 'hdet-stat-div', cx, m.dividerY, innerW, '核心属性', CYBER.gold, accent);

    const nextDmgMul = (hero.damageMul ?? 1)
        * (1 + Math.min(hero.maxLevel - 1, lv) * HERO_LEVEL_DAMAGE_STEP)
        * (1 + aw * (hero.awaken.damageBonus ?? 0));
    const colGap = 14;
    const cardW = Math.floor((innerW - colGap) / 2);
    const leftColX = cx - cardW * 0.5 - colGap * 0.5;
    const rightColX = cx + cardW * 0.5 + colGap * 0.5;

    drawStatCard(
        cmds,
        'hdet-stat-dmg',
        leftColX,
        m.statRow0Y,
        cardW,
        m.statRowH,
        '火力倍率',
        `×${bonuses.damageMul.toFixed(2)}`,
        COLORS.brightGold,
        {
            deltaText: !maxed ? `→ ×${nextDmgMul.toFixed(2)} ▲` : (awCost !== null ? '可觉醒' : '已满'),
            deltaColor: maxed ? COLORS.awakenBright : COLORS.goodBright,
            rightNote: `总 ×${overview.damageMul.toFixed(2)}`,
        },
    );
    drawStatCard(
        cmds,
        'hdet-stat-squad',
        rightColX,
        m.statRow0Y,
        cardW,
        m.statRowH,
        '小队编制',
        `开局+${bonuses.initialUnitsDelta}  上限+${bonuses.maxUnitsDelta}`,
        COLORS.cyanBright,
        {
            deltaText: !maxed ? `上限+${HERO_LEVEL_MAX_UNITS_STEP} ▲` : (hero.awaken.maxUnits ? `觉+${hero.awaken.maxUnits}` : undefined),
            deltaColor: maxed ? COLORS.awakenBright : COLORS.goodBright,
        },
    );

    const ratePct = Math.round((1 - bonuses.intervalMul) * 100);
    const tempoParts: string[] = [];
    if (ratePct > 0) tempoParts.push(`射速+${ratePct}%`);
    if (bonuses.fireRangeDelta > 0) tempoParts.push(`射程+${bonuses.fireRangeDelta.toFixed(1)}`);
    const tempoValue = tempoParts.length > 0 ? tempoParts.join('  ') : '标准';
    drawStatCard(
        cmds,
        'hdet-stat-tempo',
        leftColX,
        m.statRow1Y,
        cardW,
        m.statRowH,
        '射速 / 射程',
        tempoValue,
        hero.accent,
        {
            deltaText: hero.awaken.fireRange ? `觉+${hero.awaken.fireRange}格` : (hero.awaken.intervalMul ? '觉+射速' : undefined),
            deltaColor: COLORS.awakenBright,
            rightNote: `总程 ${overview.fireRange.toFixed(1)}`,
        },
    );
    drawStatCard(
        cmds,
        'hdet-stat-eco',
        rightColX,
        m.statRow1Y,
        cardW,
        m.statRowH,
        '门 / 米饭',
        `门+${bonuses.goodGateBonus}  米饭+${bonuses.riceBonusPct}%`,
        COLORS.goodBright,
        {
            deltaText: !maxed ? `米饭+${HERO_LEVEL_RICE_PCT_STEP}% ▲` : undefined,
        },
    );

    // 4. Concise Next-Level / Awakening Strip
    framePlaque(
        cmds,
        'hdet-next-box',
        cx,
        m.nextY,
        innerW,
        m.nextH,
        COLORS.readoutFill,
        maxed ? COLORS.awakenBorder : CYBER.cyanMid,
        maxed ? COLORS.awakenHi : CYBER.cyan,
        { alpha: 0.90, raised: false },
    );
    const nextStripText = !maxed
        ? `下一级：伤+${Math.round(HERO_LEVEL_DAMAGE_STEP * 100)}% · 上限+${HERO_LEVEL_MAX_UNITS_STEP} · 米饭+${HERO_LEVEL_RICE_PCT_STEP}%`
        : awCost !== null
            ? `满级觉醒：${hero.awakenShortTrait}（重置LV.1）`
            : '已达最高觉醒阶数';
    text(cmds, 'hdet-next-txt', cx, m.nextY, nextStripText, 15, maxed ? COLORS.awakenBright : COLORS.goodBright);

    // 5. Bottom Action Bar: Deploy + Upgrade / Awaken
    const leftBtnW = 196;
    const rightBtnW = innerW - leftBtnW - 14;
    const leftBtnX = cx - innerW * 0.5 + leftBtnW * 0.5;
    const rightBtnX = cx + innerW * 0.5 - rightBtnW * 0.5;

    button(
        cmds,
        hits,
        hover,
        'deploy-hero',
        leftBtnX,
        m.actionY,
        isDeployed ? '已上阵 ✓' : '设为上阵',
        leftBtnW,
        m.actionH,
        isDeployed ? COLORS.goodFill : COLORS.btnFill,
        isDeployed ? COLORS.goodBorder : COLORS.cyanBright,
        19,
        {
            icon: isDeployed ? 'check' : 'hero',
            iconColor: isDeployed ? COLORS.goodBright : COLORS.cyanBright,
            hi: isDeployed ? COLORS.goodHi : COLORS.btnHi,
            lip: isDeployed ? COLORS.goodLip : COLORS.btnLip,
            lipHeight: 5,
            pad: 2,
            rivets: false,
            cmdId: 'hdet-btn-deploy',
        },
    );

    const pulse = 0.5 + 0.5 * Math.sin(clock * 4.2);
    if (canUp || canAw) {
        cmds.push({
            id: 'hdet-up-aura',
            kind: 'rect',
            x: rightBtnX,
            y: m.actionY + 2,
            w: rightBtnW + 18,
            h: m.actionH + 14,
            fill: canAw ? COLORS.awakenBorder : CYBER.gold,
            alpha: 0.14 + pulse * 0.12,
            radius: 0,
        });
    }

    const actHitId = maxed ? 'hero-awaken' : 'hero-upgrade';
    const actLabel = !maxed
        ? `升级 · ${upCost} 米饭`
        : awCost === null
            ? '已满觉 ✓'
            : `觉醒 · ${awCost} 核心`;
    const actSub = !maxed
        ? `LV.${lv} → LV.${lv + 1}`
        : awCost === null
            ? '最高觉醒'
            : `觉${aw} → 觉${aw + 1}`;
    const actFill = !maxed
        ? (canUp ? COLORS.ctaFill : COLORS.badFill)
        : awCost === null
            ? COLORS.goodFill
            : canAw
                ? COLORS.awakenFill
                : COLORS.badFill;
    const actBorder = !maxed
        ? (canUp ? COLORS.ctaBorder : COLORS.badBorder)
        : awCost === null
            ? COLORS.goodBorder
            : canAw
                ? COLORS.awakenBorder
                : COLORS.badBorder;
    const actLip = !maxed
        ? (canUp ? COLORS.ctaLip : COLORS.badLip)
        : awCost === null
            ? COLORS.goodLip
            : canAw
                ? COLORS.awakenLip
                : COLORS.badLip;

    button(
        cmds,
        hits,
        hover,
        actHitId,
        rightBtnX,
        m.actionY,
        actLabel,
        rightBtnW,
        m.actionH,
        actFill,
        actBorder,
        21,
        {
            icon: maxed ? 'visa' : 'rice',
            iconColor: maxed ? COLORS.awakenHi : COLORS.ctaHi,
            sub: actSub,
            subColor: maxed ? COLORS.awakenHi : (canUp ? COLORS.ctaHi : COLORS.badHi),
            hi: maxed && canAw ? COLORS.awakenHi : COLORS.ctaHi,
            lip: actLip,
            lipHeight: 5,
            pad: 2,
            cmdId: `hdet-btn-${actHitId}`,
        },
    );

    text(cmds, 'hdet-modal-hint', cx, shell.y1 - 26, '点击外部或 ✕ 关闭', 12, COLORS.dim);
}

/**
 * Large floating Cyberpunk Weapon Detail Modal:
 * - Roomy modal shell (up to 688×980) with top-right ✕ + mask click to close
 * - Left-Image / Right-Info split: unobstructed Weapon showcase on the left, concise left-aligned info on the right
 * - Clean 2×2 stat cards, single-line next-level strip, and clear bottom action bar
 */
export function weaponDetailPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    state: OutOfMatchState,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const weapon = getArmoryDef(state.previewWeaponId ?? meta.selectedWeapon);
    const wIdx = Math.max(0, ARMORY_DEFS.findIndex(item => item.id === weapon.id));
    const unlocked = isWeaponUnlocked(meta, weapon.id);
    const isEquipped = weapon.id === meta.selectedWeapon;
    const lv = getWeaponLevel(meta, weapon.id);
    const aw = getWeaponAwakenLevel(meta, weapon.id);
    const upCost = getWeaponUpgradeCost(meta, weapon.id);
    const awCost = getWeaponAwakenCost(meta, weapon.id);
    const maxed = unlocked && upCost === null;
    const canUnlock = !unlocked && meta.visaCores >= weapon.unlockVisa;
    const canUp = unlocked && !maxed && upCost !== null && meta.rice >= upCost;
    const canAw = maxed && awCost !== null && meta.visaCores >= awCost;

    const lvMuls = getWeaponLevelMuls(lv);
    const nextLvMuls = getWeaponLevelMuls(Math.min(weapon.maxLevel, lv + 1));
    const awBonuses = getWeaponAwakenBonuses(aw);
    const overview = computeMetaOverview(meta, undefined, weapon.id);
    const live3d = state.hasLive3dBackdrop === true;
    const clock = Number.isFinite(state.clock) ? (state.clock as number) : 0;

    const m = detailDeckMetrics(h, safe);
    const vp = detailShowcaseViewport(h, safe);
    const accent = aw > 0 ? COLORS.awakenBorder : weapon.color;
    const lvTag = aw > 0 ? `觉${aw} · LV.${lv}/${weapon.maxLevel}` : `LV.${lv}/${weapon.maxLevel}`;

    // 1. Large Cyberpunk Modal Shell
    const shell = pushCyberModalShell(
        cmds,
        hits,
        hover,
        'wdet-modal',
        'detail-back',
        m.panelW,
        m.panelH,
        h,
        safe,
        { border: accent, accent: CYBER.gold },
    );
    const cx = shell.cx;
    const innerW = m.innerW;

    drawDetailModalHeader(
        cmds,
        hits,
        hover,
        shell.x0,
        shell.x1,
        shell.y0,
        cx,
        weapon.name,
        `${weapon.role} · ${wIdx + 1}/${ARMORY_DEFS.length}`,
        accent,
        'detail-prev-weapon',
        'detail-next-weapon',
    );

    // 2A. LEFT: Large Unobstructed Weapon Showcase Chamber
    framePlaque(
        cmds,
        'wdet-chamber',
        vp.x,
        vp.y,
        vp.w,
        vp.h,
        '#292b32',
        accent,
        CYBER.cyan,
        { alpha: 0.95, raised: false },
    );
    if (live3d) {
        const octS = Math.min(324, vp.w - 22, vp.h - 40);
        const artS = Math.max(120, octS - 20);
        cmds.push({
            id: 'wdet-port-aura',
            kind: 'rect',
            x: vp.x,
            y: vp.y + Math.round(octS * 0.5) + 10,
            w: Math.round(octS * 0.68),
            h: 10,
            fill: accent,
            alpha: 0.28,
            radius: 0,
        });
        pushCyberPixelOctagon(cmds, 'wdet-port-ring', {
            x: vp.x,
            y: vp.y - 2,
            w: octS,
            h: octS,
            fill: '#353740',
            rim: accent,
            rimBR: CYBER.gold,
            hiColor: COLORS.ink,
            pixel: 4,
            steps: 3,
            glowColor: accent,
            glowAlpha: 0.18,
        });
        cmds.push({
            id: 'wdet-port-art',
            kind: 'image',
            x: vp.x,
            y: vp.y - 4,
            w: artS,
            h: artS,
            asset: weapon.asset,
            alpha: unlocked ? 1 : 0.78,
        });
    } else {
        cmds.push({
            id: 'wdet-port-aura',
            kind: 'rect',
            x: vp.x,
            y: vp.y1 - 40,
            w: Math.min(240, vp.w - 48),
            h: 24,
            fill: accent,
            alpha: 0.24,
            radius: 0,
        });
        text(cmds, 'wdet-vp-hint', vp.x, vp.y1 - 18, '拖动旋转', 12, COLORS.dim);
    }

    // 2B. RIGHT: Concise Left-Aligned Info Column
    const infoCx = Math.round((m.infoX0 + m.infoX1) * 0.5);
    const infoLeft = m.infoX0 + 16;
    const infoRight = m.infoX1 - 16;
    const rGap = Math.round(lerp(10, 14, m.dt));

    // Identity & Status Card
    const idH = Math.round(lerp(90, 110, m.dt));
    const idTop = m.stageTop;
    const idY = Math.round(idTop + idH * 0.5);
    const stTxt = isEquipped ? '已装备 ✓' : unlocked ? '已解锁' : '未解锁';
    const stCol = isEquipped ? COLORS.goodBright : unlocked ? COLORS.cyanBright : COLORS.brightGold;
    framePlaque(
        cmds,
        'wdet-info-card',
        infoCx,
        idY,
        m.infoW,
        idH,
        COLORS.readoutFill,
        isEquipped ? COLORS.goodBorder : accent,
        accent,
        { alpha: 0.94, raised: false },
    );
    shadowText(cmds, 'wdet-name', infoLeft, idY - Math.round(idH * 0.22), weapon.name, m.dt > 0.4 ? 26 : 23, COLORS.ink, undefined, 'left');
    shadowText(cmds, 'wdet-status-txt', infoRight, idY - Math.round(idH * 0.22), stTxt, 15, stCol, undefined, 'right');
    text(cmds, 'wdet-role-txt', infoLeft, idY + Math.round(idH * 0.23), weapon.role, 15, weapon.color, undefined, 'left');
    text(
        cmds,
        'wdet-lv-pill',
        infoRight,
        idY + Math.round(idH * 0.23),
        unlocked ? lvTag : `${weapon.unlockVisa}核心解锁`,
        16,
        unlocked ? (aw > 0 ? COLORS.awakenBright : COLORS.brightGold) : COLORS.brightGold,
        undefined,
        'right',
    );

    // Progress Bar Card
    const progH = Math.round(lerp(60, 74, m.dt));
    const progTop = idTop + idH + rGap;
    const progY = Math.round(progTop + progH * 0.5);
    framePlaque(
        cmds,
        'wdet-prog-box',
        infoCx,
        progY,
        m.infoW,
        progH,
        COLORS.readoutFill,
        maxed ? COLORS.awakenBorder : weapon.color,
        maxed ? COLORS.awakenHi : weapon.color,
        { alpha: 0.94, raised: false },
    );
    const progTopY = progY - Math.round(progH * 0.22);
    const progBarY = progY + Math.round(progH * 0.22);
    text(
        cmds,
        'wdet-prog-lv',
        infoLeft,
        progTopY,
        aw > 0 ? `觉醒 ${aw} 阶` : '强化进度',
        14,
        aw > 0 ? COLORS.awakenBright : COLORS.muted,
        undefined,
        'left',
    );
    text(
        cmds,
        'wdet-prog-state',
        infoRight,
        progTopY,
        !unlocked ? '未解锁' : !maxed ? `LV.${lv}/${weapon.maxLevel}` : awCost !== null ? '可觉醒' : '已满觉',
        14,
        !unlocked ? COLORS.brightGold : maxed ? COLORS.awakenHi : COLORS.goodBright,
        undefined,
        'right',
    );
    segmentedBar(cmds, 'wdet-prog-bar', infoCx, progBarY, m.infoW - 32, 16, unlocked ? lv : 0, weapon.maxLevel, maxed ? COLORS.awakenBright : weapon.color);

    // Concise Trait & Awakening Card
    const passTop = progTop + progH + rGap;
    const passH = Math.max(118, m.heroSecBot - passTop);
    const passY = Math.round(passTop + passH * 0.5);
    framePlaque(
        cmds,
        'wdet-pass-box',
        infoCx,
        passY,
        m.infoW,
        passH,
        COLORS.readoutFill,
        maxed ? COLORS.awakenBorder : COLORS.gold,
        maxed ? COLORS.awakenHi : COLORS.brightGold,
        { alpha: 0.94, raised: false },
    );
    shadowText(cmds, 'wdet-pass-title', infoLeft, Math.round(passTop + passH * 0.20), weapon.passiveTitle, 18, COLORS.brightGold, undefined, 'left');
    text(cmds, 'wdet-pass-desc', infoLeft, Math.round(passTop + passH * 0.42), weapon.shortTrait, 15, COLORS.cream, undefined, 'left');
    cmds.push({
        id: 'wdet-pass-sep',
        kind: 'rect',
        x: infoCx,
        y: Math.round(passTop + passH * 0.58),
        w: m.infoW - 36,
        h: 2,
        fill: CYBER.divider,
        alpha: 0.75,
        radius: 0,
    });
    text(
        cmds,
        'wdet-pass-aw-lbl',
        infoLeft,
        Math.round(passTop + passH * 0.72),
        aw > 0 ? `觉醒 ${aw} 阶 · 每阶` : '满级觉醒',
        13,
        COLORS.muted,
        undefined,
        'left',
    );
    text(
        cmds,
        'wdet-pass-evo',
        infoLeft,
        Math.round(passTop + passH * 0.88),
        '伤+28% · 速+5% · 程+0.3',
        14,
        COLORS.awakenBright,
        undefined,
        'left',
    );

    // 3. Middle Section: Roomy 2x2 Stat Breakdown
    sectionDivider(cmds, 'wdet-stat-div', cx, m.dividerY, innerW, '核心属性', CYBER.gold, accent);

    const totalWeaponDmg = (weapon.damageMul ?? 1) * lvMuls.dmgMul * awBonuses.dmgMul;
    const nextWeaponDmg = (weapon.damageMul ?? 1) * nextLvMuls.dmgMul * awBonuses.dmgMul;
    const totalWeaponInt = (weapon.intervalMul ?? 1) * lvMuls.intMul * awBonuses.intMul;
    const nextWeaponInt = (weapon.intervalMul ?? 1) * nextLvMuls.intMul * awBonuses.intMul;
    const pellets = 1 + (weapon.pelletsBonus ?? 0);
    const totalRangeDelta = (weapon.fireRangeDelta ?? 0) + awBonuses.fireRangeDelta;
    const rangeDeltaStr = totalRangeDelta >= 0 ? `+${totalRangeDelta.toFixed(1)}` : `${totalRangeDelta.toFixed(1)}`;

    const colGap = 14;
    const cardW = Math.floor((innerW - colGap) / 2);
    const leftColX = cx - cardW * 0.5 - colGap * 0.5;
    const rightColX = cx + cardW * 0.5 + colGap * 0.5;

    drawStatCard(
        cmds,
        'wdet-stat-dmg',
        leftColX,
        m.statRow0Y,
        cardW,
        m.statRowH,
        '火力倍率',
        `×${totalWeaponDmg.toFixed(2)}`,
        COLORS.brightGold,
        {
            deltaText: unlocked && !maxed ? `→ ×${nextWeaponDmg.toFixed(2)} ▲` : (maxed ? '觉+28%' : undefined),
            deltaColor: maxed ? COLORS.awakenBright : COLORS.goodBright,
            rightNote: `总 ×${overview.damageMul.toFixed(2)}`,
        },
    );
    drawStatCard(
        cmds,
        'wdet-stat-rate',
        rightColX,
        m.statRow0Y,
        cardW,
        m.statRowH,
        '射击间隔',
        `×${totalWeaponInt.toFixed(2)}`,
        COLORS.cyanBright,
        {
            deltaText: unlocked && !maxed ? `→ ×${nextWeaponInt.toFixed(2)} ▲` : (maxed ? '觉-5%' : undefined),
            deltaColor: maxed ? COLORS.awakenBright : COLORS.goodBright,
            rightNote: '越低越快',
        },
    );
    drawStatCard(
        cmds,
        'wdet-stat-range',
        leftColX,
        m.statRow1Y,
        cardW,
        m.statRowH,
        '射程 / 弹丸',
        `程${rangeDeltaStr}  ${pellets}弹`,
        weapon.color,
        {
            deltaText: maxed ? `觉+${WEAPON_AWAKEN_RANGE_STEP.toFixed(1)}格` : undefined,
            deltaColor: COLORS.awakenBright,
            rightNote: `总程 ${overview.fireRange.toFixed(1)}`,
        },
    );
    drawStatCard(
        cmds,
        'wdet-stat-aw',
        rightColX,
        m.statRow1Y,
        cardW,
        m.statRowH,
        '核心觉醒',
        aw > 0 ? `觉${aw}  伤+${Math.round(aw * WEAPON_AWAKEN_DAMAGE_STEP * 100)}%` : '未觉醒',
        COLORS.awakenBright,
        {
            deltaText: aw > 0 ? `程+${awBonuses.fireRangeDelta.toFixed(1)}` : '满级解锁',
            deltaColor: aw > 0 ? COLORS.awakenBright : COLORS.dim,
        },
    );

    // 4. Concise Next-Level / Awakening Strip
    framePlaque(
        cmds,
        'wdet-next-box',
        cx,
        m.nextY,
        innerW,
        m.nextH,
        COLORS.readoutFill,
        !unlocked ? COLORS.brightGold : maxed ? COLORS.awakenBorder : CYBER.cyanMid,
        !unlocked ? COLORS.ctaHi : maxed ? COLORS.awakenHi : CYBER.cyan,
        { alpha: 0.90, raised: false },
    );
    const wNextText = !unlocked
        ? `需消耗 ${weapon.unlockVisa} VISA核心解锁后强化`
        : !maxed
            ? `下一级：伤害+18% · 射速+5%`
            : awCost !== null
                ? `满级觉醒：伤+28% · 速+5% · 程+0.3（重置LV.1）`
                : '已达最高觉醒阶数';
    text(cmds, 'wdet-next-txt', cx, m.nextY, wNextText, 15, !unlocked ? COLORS.brightGold : maxed ? COLORS.awakenBright : COLORS.goodBright);

    // 5. Bottom Action Bar: Unlock/Equip + Upgrade/Awaken
    const leftBtnW = 196;
    const rightBtnW = innerW - leftBtnW - 14;
    const leftBtnX = cx - innerW * 0.5 + leftBtnW * 0.5;
    const rightBtnX = cx + innerW * 0.5 - rightBtnW * 0.5;

    const primaryLabel = isEquipped
        ? '已装备 ✓'
        : unlocked
            ? '装备'
            : `解锁 ${weapon.unlockVisa}核心`;
    const primaryFill = isEquipped
        ? COLORS.goodFill
        : unlocked
            ? COLORS.btnFill
            : canUnlock
                ? COLORS.activeFill
                : COLORS.disabledFill;
    const primaryBorder = isEquipped
        ? COLORS.goodBorder
        : unlocked
            ? COLORS.cyanBright
            : canUnlock
                ? COLORS.brightGold
                : COLORS.disabledBorder;
    const primaryLip = isEquipped
        ? COLORS.goodLip
        : unlocked
            ? COLORS.btnLip
            : canUnlock
                ? COLORS.activeLip
                : COLORS.disabledLip;
    button(
        cmds,
        hits,
        hover,
        'weapon-primary',
        leftBtnX,
        m.actionY,
        primaryLabel,
        leftBtnW,
        m.actionH,
        primaryFill,
        primaryBorder,
        19,
        {
            icon: isEquipped ? 'check' : unlocked ? 'armory' : 'lock',
            iconColor: isEquipped ? COLORS.goodBright : unlocked ? COLORS.cyanBright : COLORS.brightGold,
            hi: isEquipped ? COLORS.goodHi : COLORS.ctaHi,
            lip: primaryLip,
            lipHeight: 5,
            pad: 2,
            rivets: false,
            cmdId: 'wdet-btn-primary',
        },
    );

    const pulse = 0.5 + 0.5 * Math.sin(clock * 4.2);
    if (canUp || canAw) {
        cmds.push({
            id: 'wdet-up-aura',
            kind: 'rect',
            x: rightBtnX,
            y: m.actionY + 2,
            w: rightBtnW + 18,
            h: m.actionH + 14,
            fill: canAw ? COLORS.awakenBorder : weapon.color,
            alpha: 0.14 + pulse * 0.12,
            radius: 0,
        });
    }

    const upHitId = maxed ? 'weapon-awaken' : 'weapon-upgrade';
    const upLabel = !unlocked
        ? '未解锁'
        : !maxed
            ? `强化 · ${upCost} 米饭`
            : awCost === null
                ? '已满觉 ✓'
                : `觉醒 · ${awCost} 核心`;
    const upSub = !unlocked
        ? '请先左侧解锁'
        : !maxed
            ? `LV.${lv} → LV.${lv + 1}`
            : awCost === null
                ? '最高觉醒'
                : `觉${aw} → 觉${aw + 1}`;
    const upFill = !unlocked
        ? COLORS.disabledFill
        : !maxed
            ? (canUp ? COLORS.ctaFill : COLORS.badFill)
            : awCost === null
                ? COLORS.goodFill
                : canAw
                    ? COLORS.awakenFill
                    : COLORS.badFill;
    const upBorder = !unlocked
        ? COLORS.disabledBorder
        : !maxed
            ? (canUp ? COLORS.ctaBorder : COLORS.badBorder)
            : awCost === null
                ? COLORS.goodBorder
                : canAw
                    ? COLORS.awakenBorder
                    : COLORS.badBorder;
    const upLip = !unlocked
        ? COLORS.disabledLip
        : !maxed
            ? (canUp ? COLORS.ctaLip : COLORS.badLip)
            : awCost === null
                ? COLORS.goodLip
                : canAw
                    ? COLORS.awakenLip
                    : COLORS.badLip;

    button(
        cmds,
        hits,
        hover,
        upHitId,
        rightBtnX,
        m.actionY,
        upLabel,
        rightBtnW,
        m.actionH,
        upFill,
        upBorder,
        21,
        {
            icon: !unlocked ? 'lock' : maxed ? 'visa' : 'rice',
            iconColor: !unlocked ? COLORS.dim : maxed ? COLORS.awakenHi : COLORS.ctaHi,
            sub: upSub,
            subColor: !unlocked ? COLORS.muted : maxed ? COLORS.awakenHi : (canUp ? COLORS.ctaHi : COLORS.badHi),
            hi: maxed && canAw ? COLORS.awakenHi : COLORS.ctaHi,
            lip: upLip,
            lipHeight: 5,
            pad: 2,
            disabled: !unlocked,
            cmdId: `wdet-btn-${upHitId}`,
        },
    );

    text(cmds, 'wdet-modal-hint', cx, shell.y1 - 26, '点击外部或 ✕ 关闭', 12, COLORS.dim);
}
