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
import {
    COLORS, CYBER, button, detailDeckMetrics, detailShowcaseViewport,
    framePlaque, lerp, raritySlot, segmentedBar, shadowText, text,
} from '../OutOfMatchWidgets';

function drawDetailHeader(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    headerY: number,
    title: string,
    sub: string,
    accent: string,
    prevHitId: string,
    nextHitId: string,
    indexLabel: string,
) {
    // Subtle dark header band
    cmds.push({
        id: 'det-hdr-bg',
        kind: 'rect',
        x: 360,
        y: headerY,
        w: 656,
        h: 50,
        fill: CYBER.deckBg,
        alpha: 0.56,
        radius: 0,
    });
    // Horizon accent line under center title (strictly between Back & Prev/Next controls)
    cmds.push({ id: 'det-hdr-line', kind: 'line', x: 158, y: headerY + 23, x2: 556, y2: headerY + 23, stroke: accent, line: 1.5, alpha: 0.72 });
    cmds.push({ id: 'det-hdr-pip-l', kind: 'rect', x: 158, y: headerY + 23, w: 5, h: 5, fill: CYBER.cyan, radius: 0 });
    cmds.push({ id: 'det-hdr-pip-r', kind: 'rect', x: 556, y: headerY + 23, w: 5, h: 5, fill: CYBER.gold, radius: 0 });

    // Back button (left)
    button(
        cmds,
        hits,
        hover,
        'detail-back',
        84,
        headerY,
        '‹ 返回',
        104,
        44,
        COLORS.btnFill,
        COLORS.cyanBright,
        17,
        { lipHeight: 4, pad: 2, rivets: false },
    );

    // Center title & subtitle
    cmds.push({ id: 'det-title-glc', kind: 'text', x: 359, y: headerY - 9, text: title, size: 24, bold: true, fill: CYBER.cyanMid, alpha: 0.42 });
    shadowText(cmds, 'det-title', 357, headerY - 9, title, 24, CYBER.gold);
    text(cmds, 'det-sub', 357, headerY + 13, `${sub} · ${indexLabel}`, 13, '#a6dce8');

    // Quick Prev / Next switcher buttons (right)
    button(
        cmds,
        hits,
        hover,
        prevHitId,
        594,
        headerY,
        '◂',
        46,
        44,
        COLORS.btnFill,
        COLORS.btnBorder,
        20,
        { lipHeight: 4, pad: 2, rivets: false },
    );
    button(
        cmds,
        hits,
        hover,
        nextHitId,
        656,
        headerY,
        '▸',
        46,
        44,
        COLORS.btnFill,
        COLORS.btnBorder,
        20,
        { lipHeight: 4, pad: 2, rivets: false },
    );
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
    sub: string,
    accent: string,
    deltaText?: string,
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
    const topY = y - Math.round(h * 0.28);
    const midY = y + Math.round(h * 0.02);
    const botY = y + Math.round(h * 0.31);
    text(cmds, `${id}-lbl`, x - (deltaText ? 58 : 0), topY, label, 13, COLORS.muted);
    if (deltaText) {
        text(cmds, `${id}-dlt`, x + 74, topY, deltaText, 12, COLORS.goodBright);
    }
    shadowText(cmds, `${id}-val`, x, midY, value, h >= 76 ? 19 : 17, accent);
    text(cmds, `${id}-sub`, x, botY, sub, 12, COLORS.cream);
}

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
    const t = m.t;
    const lvTag = aw > 0 ? `觉${aw} LV.${lv}/${hero.maxLevel}` : `LV.${lv}/${hero.maxLevel}`;

    drawDetailHeader(
        cmds,
        hits,
        hover,
        m.headerY,
        `${hero.name} · 人物详情`,
        `${hero.codename} · ${hero.role}`,
        aw > 0 ? COLORS.awakenBorder : hero.accent,
        'detail-prev-hero',
        'detail-next-hero',
        `${heroIdx + 1}/${HERO_DEFS.length}`,
    );

    // Floating corner status badges inside showcase stage (non-clickable)
    const badgeY = vp.y0 + 28;
    framePlaque(
        cmds,
        'hdet-role-pill',
        128,
        badgeY,
        184,
        44,
        COLORS.readoutFill,
        aw > 0 ? COLORS.awakenBorder : hero.accent,
        aw > 0 ? COLORS.awakenHi : hero.accent,
        { alpha: 0.90, raised: false },
    );
    shadowText(cmds, 'hdet-name', 128, badgeY - 9, `${hero.name} · ${hero.role}`, 15, COLORS.ink);
    text(cmds, 'hdet-lv-pill', 128, badgeY + 12, lvTag, 13, aw > 0 ? COLORS.awakenBright : hero.accent);

    framePlaque(
        cmds,
        'hdet-status-pill',
        592,
        badgeY,
        184,
        44,
        isDeployed ? '#143828' : COLORS.readoutFill,
        isDeployed ? COLORS.goodBorder : COLORS.cyanBright,
        isDeployed ? COLORS.goodHi : COLORS.cyanBright,
        { alpha: 0.90, raised: false },
    );
    shadowText(cmds, 'hdet-status-txt', 592, badgeY - 9, isDeployed ? '当前上阵 ✓' : '待命人物', 15, isDeployed ? COLORS.goodBright : COLORS.cyanBright);
    text(cmds, 'hdet-vp-hint', 592, badgeY + 12, '左右拖动 360° 旋转', 12, COLORS.muted);

    if (!live3d) {
        cmds.push({
            id: 'hdet-port-aura',
            kind: 'ellipse',
            x: vp.x,
            y: vp.y1 - Math.round(lerp(20, 34, t)),
            w: Math.round(lerp(196, 256, t)),
            h: Math.round(lerp(36, 48, t)),
            fill: aw > 0 ? COLORS.awakenBorder : hero.accent,
            alpha: 0.30,
        });
    }

    // 1. Level & Awakening Progress Strip
    framePlaque(
        cmds,
        'hdet-prog-box',
        360,
        m.progY,
        648,
        m.progH,
        COLORS.readoutFill,
        maxed ? COLORS.awakenBorder : hero.accent,
        maxed ? COLORS.awakenHi : hero.accent,
        { alpha: 0.94, raised: false },
    );
    const progTopY = m.progY - Math.round(m.progH * 0.22);
    const progBarY = m.progY + Math.round(m.progH * 0.22);
    shadowText(
        cmds,
        'hdet-prog-lv',
        142,
        progTopY,
        aw > 0 ? `觉醒 ${aw} 阶 · LV.${lv}/${hero.maxLevel}` : `英雄等级 LV.${lv}/${hero.maxLevel}`,
        16,
        aw > 0 ? COLORS.awakenBright : COLORS.brightGold,
    );
    const nextHint = !maxed
        ? `升至 LV.${lv + 1}：伤+${Math.round(HERO_LEVEL_DAMAGE_STEP * 100)}% · 上限+${HERO_LEVEL_MAX_UNITS_STEP} · 米饭+${HERO_LEVEL_RICE_PCT_STEP}%`
        : awCost !== null
            ? `已满级！耗 ${awCost} 核心觉醒：${hero.awakenShortTrait}`
            : '已达最高觉醒阶数';
    text(cmds, 'hdet-prog-next', 476, progTopY, nextHint, 13, maxed ? COLORS.awakenHi : COLORS.goodBright);
    segmentedBar(cmds, 'hdet-prog-bar', 360, progBarY, 608, 16, lv, hero.maxLevel, maxed ? COLORS.awakenBright : hero.accent);

    // 2. Detailed 2x2 Stat Breakdown Cards (Hero personal stats + next-level preview + squad totals)
    const nextDmgMul = (hero.damageMul ?? 1)
        * (1 + Math.min(hero.maxLevel - 1, lv) * HERO_LEVEL_DAMAGE_STEP)
        * (1 + aw * (hero.awaken.damageBonus ?? 0));
    const cardW = 316;
    drawStatCard(
        cmds,
        'hdet-stat-dmg',
        194,
        m.statRow0Y,
        cardW,
        m.statRowH,
        '英雄火力倍率',
        `×${bonuses.damageMul.toFixed(2)}`,
        `出战总火力 ×${overview.damageMul.toFixed(2)}`,
        COLORS.brightGold,
        !maxed ? `→ ×${nextDmgMul.toFixed(2)} ▲` : (awCost !== null ? '觉醒+突破' : '已满'),
    );
    drawStatCard(
        cmds,
        'hdet-stat-squad',
        526,
        m.statRow0Y,
        cardW,
        m.statRowH,
        '编制与上限加成',
        `开局 +${bonuses.initialUnitsDelta} · 上限 +${bonuses.maxUnitsDelta}`,
        `出战 ${overview.initialUnits} 人 / 上限 ${overview.maxUnits} 人`,
        COLORS.cyanBright,
        !maxed ? `上限 +${HERO_LEVEL_MAX_UNITS_STEP} ▲` : (hero.awaken.maxUnits ? `觉醒+${hero.awaken.maxUnits}` : undefined),
    );
    const ratePct = Math.round((1 - bonuses.intervalMul) * 100);
    const rateLabel = ratePct > 0 ? `射速 +${ratePct}%` : '标准射速';
    const rangeLabel = bonuses.fireRangeDelta > 0 ? `射程 +${bonuses.fireRangeDelta.toFixed(2)}格` : '标准射程';
    drawStatCard(
        cmds,
        'hdet-stat-tempo',
        194,
        m.statRow1Y,
        cardW,
        m.statRowH,
        '机动与射程修正',
        `${rateLabel} · ${rangeLabel}`,
        `总间隔 ×${overview.intervalMul.toFixed(2)} · 射程 ${overview.fireRange.toFixed(1)}格`,
        hero.accent,
        hero.awaken.fireRange ? `觉+${hero.awaken.fireRange}格` : (hero.awaken.intervalMul ? '觉+射速' : undefined),
    );
    drawStatCard(
        cmds,
        'hdet-stat-eco',
        526,
        m.statRow1Y,
        cardW,
        m.statRowH,
        '增益门与米饭收益',
        `增益门 +${bonuses.goodGateBonus} · 米饭 +${bonuses.riceBonusPct}%`,
        `当前米饭总倍率 ×${overview.riceMultiplier.toFixed(2)}`,
        COLORS.goodBright,
        !maxed ? `米饭 +${HERO_LEVEL_RICE_PCT_STEP}% ▲` : undefined,
    );

    // 3. Dedicated Passive & Awakening Archive Plaque
    framePlaque(
        cmds,
        'hdet-pass-box',
        360,
        m.passiveY,
        648,
        m.passiveH,
        COLORS.readoutFill,
        maxed ? COLORS.awakenBorder : COLORS.gold,
        maxed ? COLORS.awakenHi : COLORS.brightGold,
        { alpha: 0.94, raised: false, rivets: true, rivetColor: maxed ? COLORS.awakenBorder : hero.accent },
    );
    const wellS = Math.min(72, m.passiveH - 20);
    raritySlot(cmds, 'hdet-pass-well', 86, m.passiveY, wellS + 2, wellS + 2, aw > 0 ? COLORS.awakenBorder : hero.accent, COLORS.well);
    cmds.push({ id: 'hdet-pass-art', kind: 'image', x: 86, y: m.passiveY, w: wellS - 4, h: wellS - 4, asset: hero.asset });
    const infoX = 404;
    shadowText(
        cmds,
        'hdet-pass-title',
        infoX,
        m.passiveY - Math.round(m.passiveH * 0.28),
        `专属特性 · ${hero.passiveTitle}（${hero.codename}）`,
        17,
        COLORS.brightGold,
    );
    text(
        cmds,
        'hdet-pass-desc',
        infoX,
        m.passiveY + 2,
        hero.passiveDesc,
        14,
        COLORS.cream,
    );
    text(
        cmds,
        'hdet-pass-aw',
        infoX,
        m.passiveY + Math.round(m.passiveH * 0.30),
        aw > 0
            ? `已觉醒 ${aw} 阶 · 每阶永久：${hero.awakenShortTrait}（满级重置LV.1）`
            : `满级核心觉醒：每阶永久获得 ${hero.awakenShortTrait} 并重置LV.1`,
        13,
        COLORS.awakenBright,
    );

    // 4. Bottom Action Bar: Deploy + Huge Glowing Upgrade / Awaken CTA
    button(
        cmds,
        hits,
        hover,
        'deploy-hero',
        134,
        m.actionY,
        isDeployed ? '已上阵 ✓' : '设为上阵',
        196,
        m.actionH,
        isDeployed ? COLORS.goodFill : COLORS.btnFill,
        isDeployed ? COLORS.goodBorder : COLORS.cyanBright,
        Math.round(lerp(18, 20, t)),
        {
            icon: isDeployed ? 'check' : 'hero',
            iconColor: isDeployed ? COLORS.goodBright : COLORS.cyanBright,
            hi: isDeployed ? COLORS.goodHi : COLORS.btnHi,
            lip: isDeployed ? COLORS.goodLip : COLORS.btnLip,
            lipHeight: 6,
            pad: 2,
            rivets: false,
        },
    );

    const pulse = 0.5 + 0.5 * Math.sin(clock * 4.2);
    if (canUp || canAw) {
        cmds.push({
            id: 'hdet-up-aura',
            kind: 'ellipse',
            x: 466,
            y: m.actionY,
            w: 468,
            h: m.actionH + 20,
            fill: canAw ? COLORS.awakenBorder : CYBER.gold,
            alpha: 0.14 + pulse * 0.12,
        });
    }

    const actHitId = maxed ? 'hero-awaken' : 'hero-upgrade';
    const actLabel = !maxed
        ? `升级人物 · ${upCost} 米饭`
        : awCost === null
            ? '已达满觉 ✓'
            : `核心觉醒 · ${awCost} VISA核心`;
    const actSub = !maxed
        ? `LV.${lv} → LV.${lv + 1} · 伤+10% 上限+2 米饭+5%`
        : awCost === null
            ? '人物已突破至最高觉醒阶数'
            : `觉${aw} → 觉${aw + 1} · ${hero.awakenShortTrait}`;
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
        466,
        m.actionY,
        actLabel,
        436,
        m.actionH,
        actFill,
        actBorder,
        Math.round(lerp(20, 23, t)),
        {
            icon: maxed ? 'visa' : 'rice',
            iconColor: maxed ? COLORS.awakenHi : COLORS.ctaHi,
            sub: actSub,
            subColor: maxed ? COLORS.awakenHi : (canUp ? COLORS.ctaHi : COLORS.badHi),
            hi: maxed && canAw ? COLORS.awakenHi : COLORS.ctaHi,
            lip: actLip,
            lipHeight: 6,
            pad: 2,
        },
    );
}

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
    const t = m.t;
    const lvTag = aw > 0 ? `觉${aw} LV.${lv}/${weapon.maxLevel}` : `LV.${lv}/${weapon.maxLevel}`;

    drawDetailHeader(
        cmds,
        hits,
        hover,
        m.headerY,
        `${weapon.name} · 武器详情`,
        `${weapon.codename} · ${weapon.role}`,
        aw > 0 ? COLORS.awakenBorder : weapon.color,
        'detail-prev-weapon',
        'detail-next-weapon',
        `${wIdx + 1}/${ARMORY_DEFS.length}`,
    );

    // Floating corner badges inside showcase stage (non-clickable)
    const badgeY = vp.y0 + 28;
    framePlaque(
        cmds,
        'wdet-role-pill',
        136,
        badgeY,
        200,
        44,
        COLORS.readoutFill,
        aw > 0 ? COLORS.awakenBorder : weapon.color,
        aw > 0 ? COLORS.awakenHi : weapon.color,
        { alpha: 0.90, raised: false },
    );
    shadowText(cmds, 'wdet-name', 136, badgeY - 9, `${weapon.name} · ${weapon.role}`, 15, COLORS.ink);
    text(cmds, 'wdet-lv-pill', 136, badgeY + 12, lvTag, 13, aw > 0 ? COLORS.awakenBright : weapon.color);

    framePlaque(
        cmds,
        'wdet-status-pill',
        584,
        badgeY,
        200,
        44,
        isEquipped ? '#133325' : unlocked ? COLORS.readoutFill : '#1d2230',
        isEquipped ? COLORS.goodBorder : unlocked ? COLORS.cyanBright : COLORS.brightGold,
        isEquipped ? COLORS.goodHi : COLORS.cyanBright,
        { alpha: 0.90, raised: false },
    );
    const stTxt = isEquipped ? '当前装备 ✓' : unlocked ? '已解锁 · 可装备' : `未解锁 · ${weapon.unlockVisa}核心`;
    const stCol = isEquipped ? COLORS.goodBright : unlocked ? COLORS.cyanBright : COLORS.brightGold;
    shadowText(cmds, 'wdet-status-txt', 584, badgeY - 9, stTxt, 15, stCol);
    text(cmds, 'wdet-vp-hint', 584, badgeY + 12, '左右拖动 360° 旋转', 12, COLORS.muted);

    if (!live3d) {
        cmds.push({
            id: 'wdet-port-aura',
            kind: 'ellipse',
            x: vp.x,
            y: vp.y1 - Math.round(lerp(20, 34, t)),
            w: Math.round(lerp(204, 268, t)),
            h: Math.round(lerp(36, 48, t)),
            fill: aw > 0 ? COLORS.awakenBorder : weapon.color,
            alpha: 0.30,
        });
    }

    // 1. Level & Awakening Progress Strip
    framePlaque(
        cmds,
        'wdet-prog-box',
        360,
        m.progY,
        648,
        m.progH,
        COLORS.readoutFill,
        maxed ? COLORS.awakenBorder : weapon.color,
        maxed ? COLORS.awakenHi : weapon.color,
        { alpha: 0.94, raised: false },
    );
    const progTopY = m.progY - Math.round(m.progH * 0.22);
    const progBarY = m.progY + Math.round(m.progH * 0.22);
    shadowText(
        cmds,
        'wdet-prog-lv',
        142,
        progTopY,
        aw > 0 ? `觉醒 ${aw} 阶 · LV.${lv}/${weapon.maxLevel}` : `武器强化 LV.${lv}/${weapon.maxLevel}`,
        16,
        aw > 0 ? COLORS.awakenBright : COLORS.brightGold,
    );
    const wNextHint = !unlocked
        ? `需先消耗 ${weapon.unlockVisa} VISA核心解锁后才可强化`
        : !maxed
            ? `强化至 LV.${lv + 1}：伤害 ×${lvMuls.dmgMul.toFixed(2)}→×${nextLvMuls.dmgMul.toFixed(2)} · 射速 +5%`
            : awCost !== null
                ? `已满级！耗 ${awCost} 核心觉醒：伤+28% 射速+5% 射程+0.3`
                : '已达最高觉醒阶数';
    text(cmds, 'wdet-prog-next', 476, progTopY, wNextHint, 13, !unlocked ? COLORS.brightGold : maxed ? COLORS.awakenHi : COLORS.goodBright);
    segmentedBar(cmds, 'wdet-prog-bar', 360, progBarY, 608, 16, unlocked ? lv : 0, weapon.maxLevel, maxed ? COLORS.awakenBright : weapon.color);

    // 2. Detailed 2x2 Stat Breakdown Cards
    const totalWeaponDmg = (weapon.damageMul ?? 1) * lvMuls.dmgMul * awBonuses.dmgMul;
    const nextWeaponDmg = (weapon.damageMul ?? 1) * nextLvMuls.dmgMul * awBonuses.dmgMul;
    const totalWeaponInt = (weapon.intervalMul ?? 1) * lvMuls.intMul * awBonuses.intMul;
    const nextWeaponInt = (weapon.intervalMul ?? 1) * nextLvMuls.intMul * awBonuses.intMul;
    const pellets = 1 + (weapon.pelletsBonus ?? 0);
    const totalRangeDelta = (weapon.fireRangeDelta ?? 0) + awBonuses.fireRangeDelta;
    const rangeDeltaStr = totalRangeDelta >= 0 ? `+${totalRangeDelta.toFixed(2)}格` : `${totalRangeDelta.toFixed(2)}格`;

    const cardW = 316;
    drawStatCard(
        cmds,
        'wdet-stat-dmg',
        194,
        m.statRow0Y,
        cardW,
        m.statRowH,
        '武器火力倍率',
        `×${totalWeaponDmg.toFixed(2)}`,
        `出战总火力 ×${overview.damageMul.toFixed(2)}`,
        COLORS.brightGold,
        unlocked && !maxed ? `→ ×${nextWeaponDmg.toFixed(2)} ▲` : (maxed ? '觉醒+28%' : undefined),
    );
    drawStatCard(
        cmds,
        'wdet-stat-rate',
        526,
        m.statRow0Y,
        cardW,
        m.statRowH,
        '射击间隔（越低越快）',
        `×${totalWeaponInt.toFixed(2)}`,
        `出战总间隔 ×${overview.intervalMul.toFixed(2)}`,
        COLORS.cyanBright,
        unlocked && !maxed ? `→ ×${nextWeaponInt.toFixed(2)} ▲` : (maxed ? '觉醒-5%' : undefined),
    );
    drawStatCard(
        cmds,
        'wdet-stat-range',
        194,
        m.statRow1Y,
        cardW,
        m.statRowH,
        '射程与弹幕配置',
        `射程 ${rangeDeltaStr} · ${pellets}弹起`,
        `总射程 ${overview.fireRange.toFixed(1)}格 · 局内可升3阶`,
        weapon.color,
        maxed ? `觉+${WEAPON_AWAKEN_RANGE_STEP.toFixed(1)}格` : undefined,
    );
    drawStatCard(
        cmds,
        'wdet-stat-aw',
        526,
        m.statRow1Y,
        cardW,
        m.statRowH,
        '核心觉醒累计加成',
        aw > 0 ? `觉${aw} · 伤+${Math.round(aw * WEAPON_AWAKEN_DAMAGE_STEP * 100)}%` : '未觉醒（满级解锁）',
        aw > 0
            ? `间隔 ×${awBonuses.intMul.toFixed(2)} · 射程 +${awBonuses.fireRangeDelta.toFixed(1)}格`
            : '每阶永久 伤+28% 射速+5% 程+0.3',
        COLORS.awakenBright,
    );

    // 3. Dedicated Meme Weapon Trait & Archive Plaque
    framePlaque(
        cmds,
        'wdet-pass-box',
        360,
        m.passiveY,
        648,
        m.passiveH,
        COLORS.readoutFill,
        maxed ? COLORS.awakenBorder : COLORS.gold,
        maxed ? COLORS.awakenHi : COLORS.brightGold,
        { alpha: 0.94, raised: false, rivets: true, rivetColor: maxed ? COLORS.awakenBorder : weapon.color },
    );
    const wellS = Math.min(72, m.passiveH - 20);
    raritySlot(cmds, 'wdet-pass-well', 86, m.passiveY, wellS + 2, wellS + 2, aw > 0 ? COLORS.awakenBorder : weapon.color, COLORS.well);
    cmds.push({ id: 'wdet-pass-art', kind: 'image', x: 86, y: m.passiveY, w: wellS - 4, h: wellS - 4, asset: weapon.asset, alpha: unlocked ? 1 : 0.72 });
    const infoX = 404;
    shadowText(
        cmds,
        'wdet-pass-title',
        infoX,
        m.passiveY - Math.round(m.passiveH * 0.28),
        `武器梗技 · ${weapon.passiveTitle}（${weapon.subtitle}）`,
        16,
        COLORS.brightGold,
    );
    text(
        cmds,
        'wdet-pass-desc',
        infoX,
        m.passiveY + 2,
        weapon.passiveDesc,
        14,
        COLORS.cream,
    );
    text(
        cmds,
        'wdet-pass-evo',
        infoX,
        m.passiveY + Math.round(m.passiveH * 0.30),
        `局内成长：打破武器箱进化为 ${weapon.name}·2阶 / ${weapon.name}·3阶`,
        13,
        COLORS.cyanBright,
    );

    // 4. Bottom Action Bar: Unlock/Equip + Huge Glowing Upgrade / Awaken CTA
    const primaryLabel = isEquipped
        ? '已装备 ✓'
        : unlocked
            ? '装备武器'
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
        134,
        m.actionY,
        primaryLabel,
        196,
        m.actionH,
        primaryFill,
        primaryBorder,
        Math.round(lerp(18, 20, t)),
        {
            icon: isEquipped ? 'check' : unlocked ? 'armory' : 'lock',
            iconColor: isEquipped ? COLORS.goodBright : unlocked ? COLORS.cyanBright : COLORS.brightGold,
            hi: isEquipped ? COLORS.goodHi : COLORS.ctaHi,
            lip: primaryLip,
            lipHeight: 6,
            pad: 2,
            rivets: false,
        },
    );

    const pulse = 0.5 + 0.5 * Math.sin(clock * 4.2);
    if (canUp || canAw) {
        cmds.push({
            id: 'wdet-up-aura',
            kind: 'ellipse',
            x: 466,
            y: m.actionY,
            w: 468,
            h: m.actionH + 20,
            fill: canAw ? COLORS.awakenBorder : weapon.color,
            alpha: 0.14 + pulse * 0.12,
        });
    }

    const upHitId = maxed ? 'weapon-awaken' : 'weapon-upgrade';
    const upLabel = !unlocked
        ? '需先解锁武器'
        : !maxed
            ? `强化武器 · ${upCost} 米饭`
            : awCost === null
                ? '已达满觉 ✓'
                : `核心觉醒 · ${awCost} VISA核心`;
    const upSub = !unlocked
        ? `点击左侧按钮花费 ${weapon.unlockVisa} VISA核心解锁`
        : !maxed
            ? `LV.${lv} → LV.${lv + 1} · 武器伤害+18% 射速+5%`
            : awCost === null
                ? '武器已突破至最高觉醒阶数'
                : `觉${aw} → 觉${aw + 1} · 伤+28% 射速+5% 射程+0.3`;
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
        466,
        m.actionY,
        upLabel,
        436,
        m.actionH,
        upFill,
        upBorder,
        Math.round(lerp(20, 23, t)),
        {
            icon: !unlocked ? 'lock' : maxed ? 'visa' : 'rice',
            iconColor: !unlocked ? COLORS.dim : maxed ? COLORS.awakenHi : COLORS.ctaHi,
            sub: upSub,
            subColor: !unlocked ? COLORS.muted : maxed ? COLORS.awakenHi : (canUp ? COLORS.ctaHi : COLORS.badHi),
            hi: maxed && canAw ? COLORS.awakenHi : COLORS.ctaHi,
            lip: upLip,
            lipHeight: 6,
            pad: 2,
            disabled: !unlocked,
        },
    );
}
