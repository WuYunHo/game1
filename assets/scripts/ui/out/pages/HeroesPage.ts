import type { DrawCommand } from '../../combat/ZombieGatePresentation';
import {
    ACHIEVEMENT_DEFS, ARMORY_DEFS, BLESSING_DEFS, BLESSING_REROLL_RICE,
    HEAT_AFFIX_DEFS, HERO_DEFS, STAGES_PER_CHAPTER, TALENT_DEFS, VISA_CHARGE_MAX,
    computeMetaOverview, computeNextGoalHint, getArmoryDef, getHeroAwakenCost,
    getHeroAwakenLevel, getHeroDef, getHeroLevel, getHeroUpgradeCost,
    getMaxUnlockedStage, getStageChapterList, getStageDef, getStageTheme,
    getTalentAwakenCost, getTalentAwakenLevel, getTalentUpgradeCost, getWeaponLevel,
    getWeaponLevelMuls, getWeaponUpgradeCost, isStageCleared, isStageUnlocked,
    isWeaponUnlocked, type HeroId, type MetaSave,
} from '../../../meta/index';
import type { OutOfMatchIconKind } from '../OutOfMatchIcons';
import { OUT_UI, type OutOfMatchHit, type OutOfMatchState } from '../OutOfMatchTypes';
import { getSafeAreaInsets, type SafeAreaInsets } from '../../SafeArea';
import {
    COLORS, GUN_ICONS, TALENT_ICON_MAP, button, extraH, framePlaque,
    hasAffordableGoal, heroDeckMetrics, heroShowcaseViewport, isHot, layoutT,
    lerp, lobbyDeckMetrics, pushIcon, raritySlot, segmentedBar, shadowText,
    stationHeader, text, usableHeight, weaponShowcaseViewport,
} from '../OutOfMatchWidgets';
export function heroSubTabs(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    activeTab: 'roster' | 'talents',
    previewHeroId?: HeroId,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const deployed = getHeroDef(meta.selectedHero);
    const preview = getHeroDef(previewHeroId ?? meta.selectedHero);
    const previewLv = getHeroLevel(meta, preview.id);
    const previewAw = getHeroAwakenLevel(meta, preview.id);
    const lvTag = previewAw > 0 ? `觉${previewAw} LV.${previewLv}/${preview.maxLevel}` : `LV.${previewLv}/${preview.maxLevel}`;
    const subtitle = activeTab === 'roster'
        ? (preview.id === deployed.id
            ? `当前上阵：${deployed.name} · ${deployed.codename}（${lvTag}）`
            : `预览中：${preview.name}（${lvTag}） · 米饭升级 / 满级核心觉醒`)
        : `当前上阵：${deployed.name} · 米饭升级天赋，满级耗VISA核心觉醒并重置等级`;
    stationHeader(cmds, '英雄主界面', subtitle, 138, 60, safe);

    const tabY = 198 + safe.top;
    const tabs: Array<['roster' | 'talents', string, string, OutOfMatchIconKind]> = [
        ['roster', 'hero-tab-roster', `英雄列表 (${HERO_DEFS.length})`, 'hero'],
        ['talents', 'hero-tab-talents', '营地天赋', 'talent'],
    ];
    for (let i = 0; i < tabs.length; i++) {
        const [tabKey, hitId, label, icon] = tabs[i];
        const x = 198 + i * 324;
        const active = activeTab === tabKey;
        button(
            cmds,
            hits,
            hover,
            hitId,
            x,
            tabY,
            label,
            304,
            42,
            active ? COLORS.activeFill : COLORS.btnFill,
            active ? COLORS.brightGold : COLORS.btnBorder,
            17,
            {
                icon,
                iconColor: active ? COLORS.brightGold : COLORS.cyanBright,
                lip: active ? COLORS.activeLip : COLORS.btnLip,
                lipHeight: 4,
                pad: 2,
                rivets: false,
            },
        );
    }
}

export function heroRosterPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    state: OutOfMatchState,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const previewHero = getHeroDef(state.previewHeroId ?? meta.selectedHero);
    const isDeployed = previewHero.id === meta.selectedHero;
    const heroLv = getHeroLevel(meta, previewHero.id);
    const heroAw = getHeroAwakenLevel(meta, previewHero.id);
    const heroUpCost = getHeroUpgradeCost(meta, previewHero.id);
    const heroAwCost = getHeroAwakenCost(meta, previewHero.id);
    const heroMaxed = heroUpCost === null;
    const live3d = state.hasLive3dBackdrop === true;
    heroSubTabs(cmds, hits, hover, meta, 'roster', previewHero.id, safe);

    const overview = computeMetaOverview(meta, previewHero.id);
    const m = heroDeckMetrics(h, safe);
    const vp = heroShowcaseViewport(h, safe);
    const t = m.t;

    // Lobby-style floating corner badges in the open upper 3D showcase stage (non-clickable)
    const badgeY = vp.y0 + 30;
    const heroLvTag = heroAw > 0 ? `觉${heroAw} LV.${heroLv}/${previewHero.maxLevel}` : `LV.${heroLv}/${previewHero.maxLevel}`;
    framePlaque(
        cmds,
        'hero-role-pill',
        128,
        badgeY,
        184,
        44,
        COLORS.readoutFill,
        heroAw > 0 ? COLORS.awakenBorder : previewHero.accent,
        heroAw > 0 ? COLORS.awakenHi : previewHero.accent,
        { alpha: 0.90, raised: false },
    );
    shadowText(cmds, 'hero-name', 128, badgeY - 9, `${previewHero.name} · ${previewHero.codename}`, 16, COLORS.ink);
    text(cmds, 'hero-role-txt', 128, badgeY + 12, `${previewHero.role} · ${heroLvTag}`, 13, heroAw > 0 ? COLORS.awakenBright : previewHero.accent);

    framePlaque(
        cmds,
        'hero-active-pill',
        592,
        badgeY,
        184,
        44,
        isDeployed ? '#143828' : COLORS.readoutFill,
        isDeployed ? COLORS.goodBorder : COLORS.cyanBright,
        isDeployed ? COLORS.goodHi : COLORS.cyanBright,
        { alpha: 0.90, raised: false },
    );
    shadowText(cmds, 'hero-active-txt', 592, badgeY - 9, isDeployed ? '当前上阵 ✓' : '预览查看中', 15, isDeployed ? COLORS.goodBright : COLORS.cyanBright);
    text(cmds, 'hero-vp-hint', 592, badgeY + 12, '左右拖动 360° 预览', 12, COLORS.muted);

    // Subtle pedestal glow in 2D preview behind the centered 3D voxel model
    if (!live3d) {
        cmds.push({
            id: 'hero-port-aura',
            kind: 'ellipse',
            x: vp.x,
            y: vp.y1 - Math.round(lerp(22, 36, t)),
            w: Math.round(lerp(186, 240, t)),
            h: Math.round(lerp(36, 48, t)),
            fill: previewHero.accent,
            alpha: 0.28,
        });
    }

    // Lower Command Deck (Lobby-style): Telemetry Strip + Passive & Dual Actions + Left-Aligned Hero List
    framePlaque(cmds, 'hero-stat-strip', 360, m.stripY, 648, m.stripH, COLORS.readoutFill, COLORS.readoutBorder, COLORS.cyan, { alpha: 0.94, raised: false });
    const stats: Array<[string, string]> = [
        [`开局 ${overview.initialUnits}/${overview.maxUnits}`, COLORS.cyanBright],
        [`火力 ×${overview.damageMul.toFixed(2)}`, COLORS.brightGold],
        [`射程 ${overview.fireRange.toFixed(1)}格`, COLORS.goodBright],
        [`英雄 ${heroLvTag}`, heroAw > 0 ? COLORS.awakenBright : previewHero.accent],
    ];
    for (let i = 0; i < stats.length; i++) {
        const [label, col] = stats[i];
        const sx = 122 + i * 158;
        text(cmds, `hero-stat-${i}`, sx, m.stripY, label, 14, col);
    }

    // Left: Recessed Passive & Awakening Preview Plaque (x = 172, w = 272 -> [36, 308])
    framePlaque(
        cmds,
        'hero-pass-box',
        172,
        m.actionY,
        272,
        m.actionH,
        COLORS.readoutFill,
        heroMaxed ? COLORS.awakenBorder : COLORS.gold,
        heroMaxed ? COLORS.awakenHi : COLORS.brightGold,
        { raised: false, rivets: true, rivetColor: heroMaxed ? COLORS.awakenBorder : previewHero.accent },
    );
    shadowText(
        cmds,
        'hero-pass-title',
        172,
        m.actionY - Math.round(m.actionH * 0.22),
        heroAw > 0 ? `特性 · ${previewHero.passiveTitle} (觉${heroAw})` : `特性 · ${previewHero.passiveTitle}`,
        15,
        heroMaxed ? COLORS.awakenBright : COLORS.brightGold,
    );
    text(
        cmds,
        'hero-pass-desc',
        172,
        m.actionY + Math.round(m.actionH * 0.22),
        heroMaxed ? `觉醒: ${previewHero.awakenShortTrait}` : previewHero.shortTrait,
        13,
        heroMaxed ? COLORS.awakenHi : COLORS.cream,
    );

    // Middle-Right: Explicit Deploy ("上阵") Button (x = 412, w = 176 -> hit [322, 502])
    button(
        cmds,
        hits,
        hover,
        'deploy-hero',
        412,
        m.actionY,
        isDeployed ? '已上阵 ✓' : '设为上阵',
        176,
        m.actionH,
        isDeployed ? COLORS.goodFill : COLORS.ctaFill,
        isDeployed ? COLORS.goodBorder : COLORS.ctaBorder,
        Math.round(lerp(16, 18, t)),
        {
            hi: isDeployed ? COLORS.goodHi : COLORS.ctaHi,
            lip: isDeployed ? COLORS.goodLip : COLORS.ctaLip,
            lipHeight: 5,
            pad: 2,
            rivets: false,
        },
    );

    // Far-Right: Hero Rice Upgrade / VISA Awaken Button (x = 598, w = 172 -> hit [510, 686])
    const canHeroUp = !heroMaxed && heroUpCost !== null && meta.rice >= heroUpCost;
    const canHeroAw = heroMaxed && heroAwCost !== null && meta.visaCores >= heroAwCost;
    const heroActHitId = heroMaxed ? 'hero-awaken' : 'hero-upgrade';
    const heroActLabel = !heroMaxed
        ? `升级 ${heroUpCost}米`
        : heroAwCost === null
            ? '已满觉 ✓'
            : `觉醒 ${heroAwCost}核心`;
    const heroActFill = !heroMaxed
        ? (canHeroUp ? COLORS.ctaFill : COLORS.badFill)
        : heroAwCost === null
            ? COLORS.goodFill
            : canHeroAw
                ? COLORS.awakenFill
                : COLORS.badFill;
    const heroActBorder = !heroMaxed
        ? (canHeroUp ? COLORS.ctaBorder : COLORS.badBorder)
        : heroAwCost === null
            ? COLORS.goodBorder
            : canHeroAw
                ? COLORS.awakenBorder
                : COLORS.badBorder;
    const heroActLip = !heroMaxed
        ? (canHeroUp ? COLORS.ctaLip : COLORS.badLip)
        : heroAwCost === null
            ? COLORS.goodLip
            : canHeroAw
                ? COLORS.awakenLip
                : COLORS.badLip;
    button(
        cmds,
        hits,
        hover,
        heroActHitId,
        598,
        m.actionY,
        heroActLabel,
        172,
        m.actionH,
        heroActFill,
        heroActBorder,
        Math.round(lerp(16, 18, t)),
        {
            hi: heroMaxed && canHeroAw ? COLORS.awakenHi : undefined,
            lip: heroActLip,
            lipHeight: 5,
            pad: 2,
            rivets: false,
        },
    );

    // Left-Aligned Hero List Grid (3 columns per row: Row 0 = 0..2, Row 1 = 3..4 left-aligned!)
    const cardW = 204;
    const cardH = m.cardH;
    for (let i = 0; i < HERO_DEFS.length; i++) {
        const item = HERO_DEFS[i];
        const col = i % 3;
        const row = Math.floor(i / 3);
        const x = 136 + col * 224;
        const y = row === 0 ? m.row0Y : m.row1Y;
        const deployed = meta.selectedHero === item.id;
        const previewing = previewHero.id === item.id;
        const itemLv = getHeroLevel(meta, item.id);
        const itemAw = getHeroAwakenLevel(meta, item.id);
        const itemMaxed = itemLv >= item.maxLevel;
        const hot = isHot(hover, x, y, cardW, cardH);

        const fill = previewing ? COLORS.activeFill : deployed ? '#172c26' : hot ? COLORS.btnHover : COLORS.btnFill;
        const border = previewing ? COLORS.brightGold : deployed ? COLORS.goodBorder : hot ? COLORS.ctaHi : item.accent;
        const lip = previewing ? COLORS.activeLip : deployed ? COLORS.goodLip : COLORS.btnLip;

        framePlaque(
            cmds,
            `hero-card-${item.id}`,
            x,
            hot ? y - 1 : y,
            cardW,
            cardH,
            fill,
            border,
            previewing || hot ? COLORS.ctaHi : item.accent,
            { raised: true, lip, lipHeight: 5, rivets: true, rivetColor: border },
        );

        const pillH = 24;
        const pillY = y + cardH * 0.5 - 16;
        const bodyCenterY = Math.round((y - cardH * 0.5 + (pillY - pillH * 0.5)) * 0.5);
        const wellS = Math.round(lerp(52, 74, t));
        const portX = x - Math.round(lerp(58, 54, t));
        raritySlot(cmds, `hero-cwell-${item.id}`, portX, bodyCenterY, wellS + 2, wellS + 2, previewing ? COLORS.brightGold : item.accent, COLORS.well);
        cmds.push({
            id: `hero-cart-${item.id}`,
            kind: 'image',
            x: portX,
            y: bodyCenterY,
            w: wellS,
            h: wellS,
            asset: item.asset,
        });

        const txtX = x + Math.round(lerp(32, 36, t));
        shadowText(cmds, `hero-cname-${item.id}`, txtX, bodyCenterY - Math.round(lerp(13, 18, t)), item.name, Math.round(lerp(18, 21, t)), previewing ? COLORS.brightGold : COLORS.ink);
        const cardRoleLabel = itemAw > 0 ? `觉${itemAw} LV.${itemLv}` : `${item.role} LV.${itemLv}`;
        text(cmds, `hero-crole-${item.id}`, txtX, bodyCenterY + Math.round(lerp(12, 10, t)), cardRoleLabel, 13, previewing ? COLORS.ctaHi : itemAw > 0 ? COLORS.awakenBright : COLORS.muted);
        if (cardH >= 132) {
            text(cmds, `hero-ccode-${item.id}`, txtX, bodyCenterY + 30, item.codename, 12, COLORS.dim);
        }

        const pillFill = deployed ? '#133325' : previewing ? '#4f3912' : itemMaxed ? '#2a1b42' : COLORS.well;
        const pillBorder = deployed ? COLORS.goodBorder : previewing ? COLORS.brightGold : itemMaxed ? COLORS.awakenBorder : item.accent;
        const pillText = deployed
            ? (itemMaxed ? '已上阵 · 可觉醒' : '已上阵 ✓')
            : previewing
                ? '预览中'
                : itemMaxed
                    ? '满级可觉醒'
                    : item.shortTrait;
        const pillCol = deployed ? COLORS.goodBright : previewing ? COLORS.brightGold : itemMaxed ? COLORS.awakenBright : item.accent;
        framePlaque(
            cmds,
            `hero-cpill-${item.id}`,
            x,
            pillY,
            182,
            pillH,
            pillFill,
            pillBorder,
            COLORS.ink,
            { raised: false },
        );
        text(cmds, `hero-cstat-${item.id}`, x, pillY, pillText, 13, pillCol);

        hits.push({
            id: `preview-hero-${item.id}`,
            x0: x - cardW * 0.5 - 2,
            x1: x + cardW * 0.5 + 2,
            y0: y - cardH * 0.5 - 3,
            y1: y + cardH * 0.5 + 3,
        });
    }

    // 6th Grid Slot (Row 1, Col 2): Test Button to toggle between High-Detail New Model & Legacy Original Model
    const isLegacyModel = state.heroModelVersion === 'legacy';
    const testX = 136 + 2 * 224;
    const testY = m.row1Y;
    const testHot = isHot(hover, testX, testY, cardW, cardH);
    const testFill = isLegacyModel ? COLORS.awakenFill : testHot ? COLORS.btnHover : '#1c2230';
    const testBorder = testHot ? COLORS.brightGold : isLegacyModel ? COLORS.awakenBorder : COLORS.cyanBright;
    const testHi = testHot ? COLORS.ctaHi : isLegacyModel ? COLORS.awakenHi : COLORS.btnHi;
    const testLip = isLegacyModel ? COLORS.awakenLip : COLORS.btnLip;
    framePlaque(
        cmds,
        'hero-model-test-card',
        testX,
        testHot ? testY - 1 : testY,
        cardW,
        cardH,
        testFill,
        testBorder,
        testHi,
        { raised: true, lip: testLip, lipHeight: 5, rivets: true, rivetColor: testBorder },
    );

    const testPillH = 24;
    const testPillY = testY + cardH * 0.5 - 16;
    const testBodyY = Math.round((testY - cardH * 0.5 + (testPillY - testPillH * 0.5)) * 0.5);
    const testWellS = Math.round(lerp(46, 62, t));
    const testIcoX = testX - Math.round(lerp(60, 56, t));
    raritySlot(cmds, 'hero-model-test-well', testIcoX, testBodyY, testWellS + 2, testWellS + 2, isLegacyModel ? COLORS.awakenBorder : COLORS.cyan, COLORS.well);
    pushIcon(
        cmds,
        'hero-model-test-ico',
        'dice',
        testIcoX,
        testBodyY,
        isLegacyModel ? COLORS.awakenBright : COLORS.brightGold,
        cardH >= 132 ? 2.8 : 2.3,
    );

    const testTxtX = testX + Math.round(lerp(30, 34, t));
    shadowText(
        cmds,
        'hero-model-test-title',
        testTxtX,
        testBodyY - Math.round(lerp(13, 17, t)),
        isLegacyModel ? '切回新版' : '切回原版',
        Math.round(lerp(18, 21, t)),
        testHot ? COLORS.brightGold : COLORS.ink,
    );
    text(
        cmds,
        'hero-model-test-sub',
        testTxtX,
        testBodyY + Math.round(lerp(12, 11, t)),
        '模型对比测试',
        13,
        isLegacyModel ? COLORS.awakenHi : COLORS.cyanBright,
    );

    framePlaque(
        cmds,
        'hero-model-test-pill',
        testX,
        testPillY,
        182,
        testPillH,
        isLegacyModel ? '#2a1b42' : COLORS.well,
        isLegacyModel ? COLORS.awakenBorder : COLORS.cyan,
        COLORS.ink,
        { raised: false },
    );
    text(
        cmds,
        'hero-model-test-stat',
        testX,
        testPillY,
        isLegacyModel ? '当前：原版模型' : '当前：新版高精',
        13,
        isLegacyModel ? COLORS.awakenBright : COLORS.brightGold,
    );
    hits.push({
        id: 'toggle-hero-model',
        x0: testX - cardW * 0.5 - 2,
        x1: testX + cardW * 0.5 + 2,
        y0: testY - cardH * 0.5 - 3,
        y1: testY + cardH * 0.5 + 3,
    });
}

export function talentsPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    heroSubTabs(cmds, hits, hover, meta, 'talents', undefined, safe);
    const overview = computeMetaOverview(meta);
    const t = layoutT(usableHeight(h, safe));

    const sumY = 250 + safe.top;
    framePlaque(cmds, 'tal-summary', 360, sumY, 648, 40, COLORS.readoutFill, COLORS.readoutBorder, COLORS.cyan, { raised: false });
    const stats: Array<[string, string, string]> = [
        ['开局', `${overview.initialUnits}人`, COLORS.cyanBright],
        ['上限', `${overview.maxUnits}人`, COLORS.goodBright],
        ['火力', `×${overview.damageMul.toFixed(2)}`, COLORS.brightGold],
        ['射程', `${overview.fireRange.toFixed(1)}格`, COLORS.ink],
    ];
    for (let i = 0; i < stats.length; i++) {
        const [lbl, val, col] = stats[i];
        const sx = 122 + i * 158;
        text(cmds, `tal-sum-${i}`, sx, sumY, `${lbl} ${val}`, 16, col);
    }

    const respecY = h - safe.bottom - Math.round(lerp(154, 168, t));
    const gridTop = 280 + safe.top;
    const gridBot = respecY - 38;
    const rowGap = Math.round(lerp(12, 20, t));
    const cardH = Math.min(206, Math.floor((gridBot - gridTop - rowGap * 2) / 3));
    const step = cardH + rowGap;
    const row0Y = gridTop + Math.floor(cardH * 0.5);

    for (let i = 0; i < TALENT_DEFS.length; i++) {
        const def = TALENT_DEFS[i];
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = col === 0 ? 194 : 526;
        const y = row0Y + row * step;
        const lv = meta.talents[def.id] ?? 0;
        const aw = getTalentAwakenLevel(meta, def.id);
        const cost = getTalentUpgradeCost(meta, def.id);
        const awCost = getTalentAwakenCost(meta, def.id);
        const maxed = cost === null;
        const affordable = cost !== null && meta.rice >= cost;
        const canAwaken = maxed && awCost !== null && meta.visaCores >= awCost;
        const hot = isHot(hover, x, y, 312, cardH);

        const fill = maxed
            ? (awCost === null ? COLORS.goodFill : canAwaken ? COLORS.awakenFill : COLORS.disabledFill)
            : affordable
                ? COLORS.btnFill
                : COLORS.disabledFill;
        const border = hot
            ? COLORS.brightGold
            : maxed
                ? (awCost === null ? COLORS.goodBorder : canAwaken ? COLORS.awakenBorder : COLORS.disabledBorder)
                : affordable
                    ? COLORS.ctaBorder
                    : COLORS.disabledBorder;
        const lip = maxed
            ? (awCost === null ? COLORS.goodLip : canAwaken ? COLORS.awakenLip : COLORS.disabledLip)
            : affordable
                ? COLORS.btnLip
                : COLORS.disabledLip;

        framePlaque(
            cmds,
            `tal-${def.id}`,
            x,
            hot ? y - 1 : y,
            312,
            cardH,
            fill,
            border,
            hot ? COLORS.ctaHi : maxed && canAwaken ? COLORS.awakenHi : def.accent,
            { raised: true, lip, lipHeight: 5, rivets: true, rivetColor: border },
        );

        const topY = y - Math.round(cardH * 0.28);
        raritySlot(cmds, `tal-well-${def.id}`, x - 114, topY, 44, 44, maxed && canAwaken ? COLORS.awakenBorder : def.accent, COLORS.well);
        pushIcon(cmds, `tal-ico-${def.id}`, TALENT_ICON_MAP[def.id], x - 114, topY, maxed && canAwaken ? COLORS.awakenBright : def.accent, 2.5);
        shadowText(cmds, `tal-name-${def.id}`, x - 24, topY, def.name, 20, COLORS.ink);
        const lvLabel = aw > 0 ? `觉${aw} ${lv}/${def.maxLevel}` : `${lv}/${def.maxLevel}`;
        text(cmds, `tal-lv-${def.id}`, x + 100, topY, lvLabel, 15, aw > 0 ? COLORS.awakenBright : def.accent);

        segmentedBar(cmds, `tal-bar-${def.id}`, x, y - 2, 276, 16, lv, def.maxLevel, maxed ? COLORS.awakenBright : def.accent);
        const descText = maxed
            ? `觉醒: ${def.awakenShortDesc} · 重置0级`
            : aw > 0
                ? `${def.shortDesc} · 已觉${aw}`
                : def.shortDesc;
        text(cmds, `tal-desc-${def.id}`, x, y + Math.round(cardH * 0.16), descText, 14, maxed ? COLORS.awakenHi : COLORS.muted);

        const pillY = y + Math.round(cardH * 0.34);
        framePlaque(
            cmds,
            `tal-pill-${def.id}`,
            x,
            pillY,
            274,
            32,
            maxed
                ? (awCost === null ? '#103624' : canAwaken ? '#3a1659' : COLORS.well)
                : affordable
                    ? '#6e4910'
                    : COLORS.well,
            maxed
                ? (awCost === null ? COLORS.goodBorder : canAwaken ? COLORS.awakenBorder : COLORS.disabledBorder)
                : affordable
                    ? COLORS.ctaBorder
                    : COLORS.disabledBorder,
            COLORS.ink,
            { raised: false },
        );
        text(
            cmds,
            `tal-cost-${def.id}`,
            x,
            pillY,
            maxed
                ? (awCost === null ? '已满觉 ✓' : `觉醒 · ${awCost} VISA核心`)
                : `升级 · ${cost} 米饭`,
            16,
            maxed
                ? (awCost === null ? COLORS.goodBright : canAwaken ? COLORS.awakenBright : COLORS.badBright)
                : affordable
                    ? COLORS.brightGold
                    : COLORS.badBright,
        );
        hits.push({
            id: maxed ? `awaken-talent-${def.id}` : `upgrade-talent-${def.id}`,
            x0: x - 159,
            x1: x + 159,
            y0: y - cardH * 0.5 - 3,
            y1: y + cardH * 0.5 + 3,
        });
    }

    button(
        cmds,
        hits,
        hover,
        'respec-talents',
        360,
        respecY,
        '免费洗点（返还米饭 · 保留觉醒）',
        460,
        52,
        COLORS.btnFill,
        COLORS.cyanBright,
        19,
        { icon: 'dice', iconColor: COLORS.cyanBright },
    );
}

