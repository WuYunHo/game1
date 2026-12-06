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
    framePlaque, pushCyberModalShell, raritySlot, segmentedBar, shadowText, text,
} from '../OutOfMatchWidgets';

function drawDetailModalHeader(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    x0: number,
    x1: number,
    cx: number,
    headerY: number,
    title: string,
    sub: string,
    accent: string,
    prevHitId: string,
    nextHitId: string,
    indexLabel: string,
) {
    // Quick Prev (left) and Quick Next (left of top-right ✕ close button, aligned to ✕ baseline)
    const btnY = headerY - 8;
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
        x1 - 74,
        btnY,
        '▸',
        40,
        40,
        COLORS.btnFill,
        COLORS.btnBorder,
        18,
        { lipHeight: 3, pad: 2, rivets: false, cmdId: `det-btn-${nextHitId}` },
    );

    // Center title & subtitle (shifted slightly left so clear of right-side ▸ + ✕ controls)
    const titleX = cx - 14;
    cmds.push({ id: 'det-title-glc', kind: 'text', x: titleX + 3, y: headerY - 9, text: title, size: 22, bold: true, fill: CYBER.cyanMid, alpha: 0.48 });
    shadowText(cmds, 'det-title', titleX, headerY - 9, title, 22, CYBER.gold);
    text(cmds, 'det-sub', titleX, headerY + 14, `${sub} · ${indexLabel}`, 12, '#a6dce8');
    cmds.push({ id: 'det-hdr-line', kind: 'rect', x: Math.round((x0 + 68 + x1 - 106) * 0.5), y: headerY + 26, w: Math.max(40, (x1 - 106) - (x0 + 68)), h: 3, fill: accent, alpha: 0.80, radius: 0 });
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
    text(cmds, `${id}-lbl`, x - (deltaText ? 54 : 0), topY, label, 12, COLORS.muted);
    if (deltaText) {
        text(cmds, `${id}-dlt`, x + 70, topY, deltaText, 11, COLORS.goodBright);
    }
    shadowText(cmds, `${id}-val`, x, midY, value, 17, accent);
    text(cmds, `${id}-sub`, x, botY, sub, 11, COLORS.cream);
}

/**
 * Large floating Cyberpunk Hero Detail Modal:
 * - Top-right `✕` close button + mask click to close (`detail-back` / `detail-back-mask-*`)
 * - Integrated holo-showcase chamber (live 3D rotating turntable in preview; high-res portrait in live3d Cocos)
 * - Full 2×2 stat breakdown, passive/awakening archive, and glowing Upgrade / Awaken CTA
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
    const lvTag = aw > 0 ? `觉${aw} LV.${lv}/${hero.maxLevel}` : `LV.${lv}/${hero.maxLevel}`;

    // 1. Standardized Cyberpunk Large Modal Shell (top-right ✕ + mask click to close)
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
        cx,
        m.headerY,
        `${hero.name} · 人物详情`,
        `${hero.codename} · ${hero.role}`,
        accent,
        'detail-prev-hero',
        'detail-next-hero',
        `${heroIdx + 1}/${HERO_DEFS.length}`,
    );

    // 2. Holo-Showcase Chamber inside the modal
    framePlaque(
        cmds,
        'hdet-chamber',
        vp.x,
        vp.y,
        vp.w,
        vp.h,
        '#2b2c31',
        accent,
        CYBER.cyan,
        { alpha: 0.94, raised: false },
    );
    cmds.push({ id: 'hdet-chamber-scan', kind: 'rect', x: vp.x, y: vp.y, w: vp.w - 16, h: 2, fill: '#d8dbe2', alpha: 0.08, radius: 0 });
    cmds.push({
        id: 'hdet-port-aura',
        kind: 'rect',
        x: vp.x,
        y: vp.y1 - 26,
        w: 224,
        h: 28,
        fill: accent,
        alpha: 0.24,
        radius: 0,
    });
    if (live3d) {
        // In Cocos live3d mode, the 3D scene sits behind the 2D modal — display crisp pixel-octagonal frame
        pushCyberPixelOctagon(cmds, 'hdet-port-ring', {
            x: vp.x,
            y: vp.y + 4,
            w: 156,
            h: 156,
            fill: '#36383f',
            rim: accent,
            rimBR: CYBER.gold,
            hiColor: COLORS.ink,
            pixel: 4,
            steps: 3,
            glowColor: accent,
            glowAlpha: 0.16,
        });
        cmds.push({
            id: 'hdet-port-art',
            kind: 'image',
            x: vp.x,
            y: vp.y + 2,
            w: 132,
            h: 132,
            asset: hero.asset,
        });
    }

    // Corner status badges inside chamber (non-clickable)
    const badgeY = vp.y0 + 28;
    const badgeW = 170;
    framePlaque(
        cmds,
        'hdet-role-pill',
        vp.x0 + badgeW * 0.5 + 10,
        badgeY,
        badgeW,
        40,
        COLORS.readoutFill,
        accent,
        accent,
        { alpha: 0.88, raised: false },
    );
    shadowText(cmds, 'hdet-name', vp.x0 + badgeW * 0.5 + 10, badgeY - 8, `${hero.name} · ${hero.role}`, 14, COLORS.ink);
    text(cmds, 'hdet-lv-pill', vp.x0 + badgeW * 0.5 + 10, badgeY + 11, lvTag, 12, aw > 0 ? COLORS.awakenBright : hero.accent);

    framePlaque(
        cmds,
        'hdet-status-pill',
        vp.x1 - badgeW * 0.5 - 10,
        badgeY,
        badgeW,
        40,
        isDeployed ? '#143828' : COLORS.readoutFill,
        isDeployed ? COLORS.goodBorder : COLORS.cyanBright,
        isDeployed ? COLORS.goodHi : COLORS.cyanBright,
        { alpha: 0.88, raised: false },
    );
    shadowText(cmds, 'hdet-status-txt', vp.x1 - badgeW * 0.5 - 10, badgeY - 8, isDeployed ? '当前上阵 ✓' : '待命人物', 14, isDeployed ? COLORS.goodBright : COLORS.cyanBright);
    text(cmds, 'hdet-vp-hint', vp.x1 - badgeW * 0.5 - 10, badgeY + 11, live3d ? '详情与强化升级' : '左右拖动 360° 旋转', 11, COLORS.muted);

    // 3. Level & Awakening Progress Strip
    framePlaque(
        cmds,
        'hdet-prog-box',
        cx,
        m.progY,
        innerW,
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
        cx - innerW * 0.5 + 102,
        progTopY,
        aw > 0 ? `觉醒 ${aw} 阶 · LV.${lv}/${hero.maxLevel}` : `英雄等级 LV.${lv}/${hero.maxLevel}`,
        14,
        aw > 0 ? COLORS.awakenBright : COLORS.brightGold,
    );
    const nextHint = !maxed
        ? `升至 LV.${lv + 1}：伤+${Math.round(HERO_LEVEL_DAMAGE_STEP * 100)}% · 上限+${HERO_LEVEL_MAX_UNITS_STEP} · 米饭+${HERO_LEVEL_RICE_PCT_STEP}%`
        : awCost !== null
            ? `已满级！耗 ${awCost} 核心觉醒：${hero.awakenShortTrait}`
            : '已达最高觉醒阶数';
    text(cmds, 'hdet-prog-next', cx + 106, progTopY, nextHint, 12, maxed ? COLORS.awakenHi : COLORS.goodBright);
    segmentedBar(cmds, 'hdet-prog-bar', cx, progBarY, innerW - 36, 14, lv, hero.maxLevel, maxed ? COLORS.awakenBright : hero.accent);

    // 4. Detailed 2x2 Stat Breakdown Cards
    const nextDmgMul = (hero.damageMul ?? 1)
        * (1 + Math.min(hero.maxLevel - 1, lv) * HERO_LEVEL_DAMAGE_STEP)
        * (1 + aw * (hero.awaken.damageBonus ?? 0));
    const colGap = 10;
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
        '英雄火力倍率',
        `×${bonuses.damageMul.toFixed(2)}`,
        `出战总火力 ×${overview.damageMul.toFixed(2)}`,
        COLORS.brightGold,
        !maxed ? `→ ×${nextDmgMul.toFixed(2)} ▲` : (awCost !== null ? '觉醒+突破' : '已满'),
    );
    drawStatCard(
        cmds,
        'hdet-stat-squad',
        rightColX,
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
        leftColX,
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
        rightColX,
        m.statRow1Y,
        cardW,
        m.statRowH,
        '增益门与米饭收益',
        `增益门 +${bonuses.goodGateBonus} · 米饭 +${bonuses.riceBonusPct}%`,
        `当前米饭总倍率 ×${overview.riceMultiplier.toFixed(2)}`,
        COLORS.goodBright,
        !maxed ? `米饭 +${HERO_LEVEL_RICE_PCT_STEP}% ▲` : undefined,
    );

    // 5. Dedicated Passive & Awakening Archive Plaque
    framePlaque(
        cmds,
        'hdet-pass-box',
        cx,
        m.passiveY,
        innerW,
        m.passiveH,
        COLORS.readoutFill,
        maxed ? COLORS.awakenBorder : COLORS.gold,
        maxed ? COLORS.awakenHi : COLORS.brightGold,
        { alpha: 0.94, raised: false },
    );
    const wellS = Math.min(64, m.passiveH - 22);
    const wellX = cx - innerW * 0.5 + 48;
    raritySlot(cmds, 'hdet-pass-well', wellX, m.passiveY, wellS + 2, wellS + 2, accent, COLORS.well);
    cmds.push({ id: 'hdet-pass-art', kind: 'image', x: wellX, y: m.passiveY, w: wellS - 4, h: wellS - 4, asset: hero.asset });
    const infoX = cx + 38;
    shadowText(
        cmds,
        'hdet-pass-title',
        infoX,
        m.passiveY - Math.round(m.passiveH * 0.28),
        `专属特性 · ${hero.passiveTitle}（${hero.codename}）`,
        15,
        COLORS.brightGold,
    );
    text(cmds, 'hdet-pass-desc', infoX, m.passiveY + 2, hero.passiveDesc, 13, COLORS.cream);
    text(
        cmds,
        'hdet-pass-aw',
        infoX,
        m.passiveY + Math.round(m.passiveH * 0.30),
        aw > 0
            ? `已觉醒 ${aw} 阶 · 每阶永久：${hero.awakenShortTrait}（满级重置LV.1）`
            : `满级核心觉醒：每阶永久获得 ${hero.awakenShortTrait} 并重置LV.1`,
        12,
        COLORS.awakenBright,
    );

    // 6. Bottom Action Bar inside modal: Deploy + Glowing Upgrade / Awaken CTA
    const leftBtnW = 186;
    const rightBtnW = innerW - leftBtnW - 12;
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
        18,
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
            w: rightBtnW + 20,
            h: m.actionH + 16,
            fill: canAw ? COLORS.awakenBorder : CYBER.gold,
            alpha: 0.14 + pulse * 0.12,
            radius: 0,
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
        rightBtnX,
        m.actionY,
        actLabel,
        rightBtnW,
        m.actionH,
        actFill,
        actBorder,
        20,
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

    text(cmds, 'hdet-modal-hint', cx, shell.y1 - 28, '点击空白遮罩或右上角 ✕ 关闭', 12, COLORS.dim);
}

/**
 * Large floating Cyberpunk Weapon Detail Modal:
 * - Top-right `✕` close button + mask click to close (`detail-back` / `detail-back-mask-*`)
 * - Integrated holo-showcase chamber (live 3D rotating weapon in preview; high-res art in live3d Cocos)
 * - Full 2×2 stat breakdown, weapon trait plaque, and Unlock/Equip + Upgrade/Awaken CTA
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
    const lvTag = aw > 0 ? `觉${aw} LV.${lv}/${weapon.maxLevel}` : `LV.${lv}/${weapon.maxLevel}`;

    // 1. Standardized Cyberpunk Large Modal Shell (top-right ✕ + mask click to close)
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
        cx,
        m.headerY,
        `${weapon.name} · 武器详情`,
        `${weapon.codename} · ${weapon.role}`,
        accent,
        'detail-prev-weapon',
        'detail-next-weapon',
        `${wIdx + 1}/${ARMORY_DEFS.length}`,
    );

    // 2. Holo-Showcase Chamber inside the modal
    framePlaque(
        cmds,
        'wdet-chamber',
        vp.x,
        vp.y,
        vp.w,
        vp.h,
        '#2b2c31',
        accent,
        CYBER.cyan,
        { alpha: 0.94, raised: false },
    );
    cmds.push({ id: 'wdet-chamber-scan', kind: 'rect', x: vp.x, y: vp.y, w: vp.w - 16, h: 2, fill: '#d8dbe2', alpha: 0.08, radius: 0 });
    cmds.push({
        id: 'wdet-port-aura',
        kind: 'rect',
        x: vp.x,
        y: vp.y1 - 26,
        w: 232,
        h: 28,
        fill: accent,
        alpha: 0.24,
        radius: 0,
    });
    if (live3d) {
        pushCyberPixelOctagon(cmds, 'wdet-port-ring', {
            x: vp.x,
            y: vp.y + 4,
            w: 156,
            h: 156,
            fill: '#36383f',
            rim: accent,
            rimBR: CYBER.gold,
            hiColor: COLORS.ink,
            pixel: 4,
            steps: 3,
            glowColor: accent,
            glowAlpha: 0.16,
        });
        cmds.push({
            id: 'wdet-port-art',
            kind: 'image',
            x: vp.x,
            y: vp.y + 2,
            w: 132,
            h: 132,
            asset: weapon.asset,
            alpha: unlocked ? 1 : 0.78,
        });
    }

    // Corner status badges inside chamber (non-clickable)
    const badgeY = vp.y0 + 28;
    const badgeW = 178;
    framePlaque(
        cmds,
        'wdet-role-pill',
        vp.x0 + badgeW * 0.5 + 10,
        badgeY,
        badgeW,
        40,
        COLORS.readoutFill,
        accent,
        accent,
        { alpha: 0.88, raised: false },
    );
    shadowText(cmds, 'wdet-name', vp.x0 + badgeW * 0.5 + 10, badgeY - 8, `${weapon.name} · ${weapon.role}`, 14, COLORS.ink);
    text(cmds, 'wdet-lv-pill', vp.x0 + badgeW * 0.5 + 10, badgeY + 11, lvTag, 12, aw > 0 ? COLORS.awakenBright : weapon.color);

    framePlaque(
        cmds,
        'wdet-status-pill',
        vp.x1 - badgeW * 0.5 - 10,
        badgeY,
        badgeW,
        40,
        isEquipped ? '#133325' : unlocked ? COLORS.readoutFill : '#1d2230',
        isEquipped ? COLORS.goodBorder : unlocked ? COLORS.cyanBright : COLORS.brightGold,
        isEquipped ? COLORS.goodHi : COLORS.cyanBright,
        { alpha: 0.88, raised: false },
    );
    const stTxt = isEquipped ? '当前装备 ✓' : unlocked ? '已解锁 · 可装备' : `未解锁 · ${weapon.unlockVisa}核心`;
    const stCol = isEquipped ? COLORS.goodBright : unlocked ? COLORS.cyanBright : COLORS.brightGold;
    shadowText(cmds, 'wdet-status-txt', vp.x1 - badgeW * 0.5 - 10, badgeY - 8, stTxt, 14, stCol);
    text(cmds, 'wdet-vp-hint', vp.x1 - badgeW * 0.5 - 10, badgeY + 11, live3d ? '详情与强化升级' : '左右拖动 360° 旋转', 11, COLORS.muted);

    // 3. Level & Awakening Progress Strip
    framePlaque(
        cmds,
        'wdet-prog-box',
        cx,
        m.progY,
        innerW,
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
        cx - innerW * 0.5 + 102,
        progTopY,
        aw > 0 ? `觉醒 ${aw} 阶 · LV.${lv}/${weapon.maxLevel}` : `武器强化 LV.${lv}/${weapon.maxLevel}`,
        14,
        aw > 0 ? COLORS.awakenBright : COLORS.brightGold,
    );
    const wNextHint = !unlocked
        ? `需先消耗 ${weapon.unlockVisa} VISA核心解锁后才可强化`
        : !maxed
            ? `强化至 LV.${lv + 1}：伤害 ×${lvMuls.dmgMul.toFixed(2)}→×${nextLvMuls.dmgMul.toFixed(2)} · 射速 +5%`
            : awCost !== null
                ? `已满级！耗 ${awCost} 核心觉醒：伤+28% 射速+5% 射程+0.3`
                : '已达最高觉醒阶数';
    text(cmds, 'wdet-prog-next', cx + 106, progTopY, wNextHint, 12, !unlocked ? COLORS.brightGold : maxed ? COLORS.awakenHi : COLORS.goodBright);
    segmentedBar(cmds, 'wdet-prog-bar', cx, progBarY, innerW - 36, 14, unlocked ? lv : 0, weapon.maxLevel, maxed ? COLORS.awakenBright : weapon.color);

    // 4. Detailed 2x2 Stat Breakdown Cards
    const totalWeaponDmg = (weapon.damageMul ?? 1) * lvMuls.dmgMul * awBonuses.dmgMul;
    const nextWeaponDmg = (weapon.damageMul ?? 1) * nextLvMuls.dmgMul * awBonuses.dmgMul;
    const totalWeaponInt = (weapon.intervalMul ?? 1) * lvMuls.intMul * awBonuses.intMul;
    const nextWeaponInt = (weapon.intervalMul ?? 1) * nextLvMuls.intMul * awBonuses.intMul;
    const pellets = 1 + (weapon.pelletsBonus ?? 0);
    const totalRangeDelta = (weapon.fireRangeDelta ?? 0) + awBonuses.fireRangeDelta;
    const rangeDeltaStr = totalRangeDelta >= 0 ? `+${totalRangeDelta.toFixed(2)}格` : `${totalRangeDelta.toFixed(2)}格`;

    const colGap = 10;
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
        '武器火力倍率',
        `×${totalWeaponDmg.toFixed(2)}`,
        `出战总火力 ×${overview.damageMul.toFixed(2)}`,
        COLORS.brightGold,
        unlocked && !maxed ? `→ ×${nextWeaponDmg.toFixed(2)} ▲` : (maxed ? '觉醒+28%' : undefined),
    );
    drawStatCard(
        cmds,
        'wdet-stat-rate',
        rightColX,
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
        leftColX,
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
        rightColX,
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

    // 5. Dedicated Meme Weapon Trait & Archive Plaque
    framePlaque(
        cmds,
        'wdet-pass-box',
        cx,
        m.passiveY,
        innerW,
        m.passiveH,
        COLORS.readoutFill,
        maxed ? COLORS.awakenBorder : COLORS.gold,
        maxed ? COLORS.awakenHi : COLORS.brightGold,
        { alpha: 0.94, raised: false },
    );
    const wellS = Math.min(64, m.passiveH - 22);
    const wellX = cx - innerW * 0.5 + 48;
    raritySlot(cmds, 'wdet-pass-well', wellX, m.passiveY, wellS + 2, wellS + 2, accent, COLORS.well);
    cmds.push({ id: 'wdet-pass-art', kind: 'image', x: wellX, y: m.passiveY, w: wellS - 4, h: wellS - 4, asset: weapon.asset, alpha: unlocked ? 1 : 0.72 });
    const infoX = cx + 38;
    shadowText(
        cmds,
        'wdet-pass-title',
        infoX,
        m.passiveY - Math.round(m.passiveH * 0.28),
        `武器梗技 · ${weapon.passiveTitle}（${weapon.subtitle}）`,
        15,
        COLORS.brightGold,
    );
    text(cmds, 'wdet-pass-desc', infoX, m.passiveY + 2, weapon.passiveDesc, 13, COLORS.cream);
    text(
        cmds,
        'wdet-pass-evo',
        infoX,
        m.passiveY + Math.round(m.passiveH * 0.30),
        `局内成长：打破武器箱进化为 ${weapon.name}·2阶 / ${weapon.name}·3阶`,
        12,
        COLORS.cyanBright,
    );

    // 6. Bottom Action Bar inside modal: Unlock/Equip + Glowing Upgrade / Awaken CTA
    const leftBtnW = 186;
    const rightBtnW = innerW - leftBtnW - 12;
    const leftBtnX = cx - innerW * 0.5 + leftBtnW * 0.5;
    const rightBtnX = cx + innerW * 0.5 - rightBtnW * 0.5;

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
        leftBtnX,
        m.actionY,
        primaryLabel,
        leftBtnW,
        m.actionH,
        primaryFill,
        primaryBorder,
        18,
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
            w: rightBtnW + 20,
            h: m.actionH + 16,
            fill: canAw ? COLORS.awakenBorder : weapon.color,
            alpha: 0.14 + pulse * 0.12,
            radius: 0,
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
        rightBtnX,
        m.actionY,
        upLabel,
        rightBtnW,
        m.actionH,
        upFill,
        upBorder,
        20,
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

    text(cmds, 'wdet-modal-hint', cx, shell.y1 - 28, '点击空白遮罩或右上角 ✕ 关闭', 12, COLORS.dim);
}
