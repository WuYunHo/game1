import type { DrawCommand } from '../../combat/ZombieGatePresentation';
import {
    ACHIEVEMENT_DEFS, ARMORY_DEFS, BLESSING_DEFS, BLESSING_REROLL_RICE,
    HEAT_AFFIX_DEFS, HERO_DEFS, STAGES_PER_CHAPTER, TALENT_DEFS, VISA_CHARGE_MAX,
    computeMetaOverview, computeNextGoalHint, getArmoryDef, getHeroAwakenCost,
    getHeroAwakenLevel, getHeroDef, getHeroLevel, getHeroUpgradeCost,
    getMaxUnlockedStage, getStageChapterList, getStageDef, getStageTheme,
    getTalentAwakenCost, getTalentAwakenLevel, getTalentUpgradeCost, getWeaponLevel,
    getWeaponLevelMuls, getWeaponUpgradeCost, isHeroUnlocked, isStageCleared, isStageUnlocked,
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
    const subtitle = activeTab === 'roster'
        ? `上阵：${deployed.name} · 点卡牌查看详情`
        : `米饭升级天赋 · 满级核心觉醒`;
    stationHeader(cmds, activeTab === 'roster' ? '英雄' : '营地天赋', subtitle, 138, 60, safe);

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
    const unlocked = isHeroUnlocked(meta, previewHero.id);
    const canUnlock = !unlocked && meta.visaCores >= previewHero.unlockVisa;
    const isDeployed = unlocked && previewHero.id === meta.selectedHero;
    const heroLv = getHeroLevel(meta, previewHero.id);
    const heroAw = getHeroAwakenLevel(meta, previewHero.id);
    const heroUpCost = unlocked ? getHeroUpgradeCost(meta, previewHero.id) : null;
    const heroAwCost = unlocked ? getHeroAwakenCost(meta, previewHero.id) : null;
    const heroMaxed = unlocked && heroUpCost === null;
    const live3d = state.hasLive3dBackdrop === true;
    heroSubTabs(cmds, hits, hover, meta, 'roster', previewHero.id, safe);

    const m = heroDeckMetrics(h, safe);
    const vp = heroShowcaseViewport(h, safe);
    const t = m.t;

    // Lobby-style floating corner badges in the open upper 3D showcase stage (non-clickable)
    const badgeY = vp.y0 + 32;
    const heroLvTag = heroAw > 0 ? `觉${heroAw} LV.${heroLv}` : `LV.${heroLv}/${previewHero.maxLevel}`;
    framePlaque(
        cmds,
        'hero-role-pill',
        142,
        badgeY,
        208,
        50,
        COLORS.readoutFill,
        !unlocked ? COLORS.disabledBorder : heroAw > 0 ? COLORS.awakenBorder : previewHero.accent,
        !unlocked ? COLORS.disabledHi : heroAw > 0 ? COLORS.awakenHi : previewHero.accent,
        { alpha: 0.90, raised: false },
    );
    shadowText(cmds, 'hero-name', 142, badgeY - 10, previewHero.name, 19, COLORS.ink);
    text(
        cmds,
        'hero-role-txt',
        142,
        badgeY + 13,
        `${previewHero.role} · ${previewHero.skills.length}技 · ${unlocked ? heroLvTag : '未解锁'}`,
        12,
        !unlocked ? COLORS.muted : heroAw > 0 ? COLORS.awakenBright : previewHero.accent,
    );

    const activePillFill = isDeployed ? '#143828' : !unlocked && canUnlock ? '#423110' : COLORS.readoutFill;
    const activePillBorder = isDeployed
        ? COLORS.goodBorder
        : !unlocked
            ? (canUnlock ? COLORS.brightGold : COLORS.disabledBorder)
            : COLORS.cyanBright;
    const activePillTitle = isDeployed
        ? '已上阵 ✓'
        : unlocked
            ? '已解锁'
            : `${previewHero.unlockVisa}核心解锁`;
    const activePillColor = isDeployed
        ? COLORS.goodBright
        : !unlocked
            ? (canUnlock ? COLORS.brightGold : COLORS.badBright)
            : COLORS.cyanBright;
    framePlaque(
        cmds,
        'hero-active-pill',
        594,
        badgeY,
        172,
        50,
        activePillFill,
        activePillBorder,
        activePillBorder,
        { alpha: 0.90, raised: false },
    );
    shadowText(cmds, 'hero-active-txt', 594, badgeY - 10, activePillTitle, 15, activePillColor);
    text(cmds, 'hero-vp-hint', 594, badgeY + 13, '拖动旋转', 12, COLORS.muted);

    // Crisp stepped-pixel pedestal glow pad in 2D preview behind the centered 3D voxel model
    if (!live3d) {
        cmds.push({
            id: 'hero-port-aura',
            kind: 'rect',
            x: vp.x,
            y: vp.y1 - Math.round(lerp(22, 34, t)),
            w: Math.round(lerp(184, 240, t)),
            h: Math.round(lerp(24, 32, t)),
            fill: previewHero.accent,
            alpha: unlocked ? 0.24 : 0.14,
            radius: 0,
        });
    }

    // Lower Command Deck: Concise Trait/Skill Summary + Deploy/Unlock & Hero Detail Entry + Hero Grid
    // Left: Recessed Concise Trait & Skill Summary Plaque (x = 168, w = 264 -> [36, 300])
    framePlaque(
        cmds,
        'hero-pass-box',
        168,
        m.actionY,
        264,
        m.actionH,
        COLORS.readoutFill,
        !unlocked ? COLORS.disabledBorder : heroMaxed ? COLORS.awakenBorder : COLORS.gold,
        !unlocked ? COLORS.disabledHi : heroMaxed ? COLORS.awakenHi : COLORS.brightGold,
        { raised: false, rivets: true, rivetColor: heroMaxed ? COLORS.awakenBorder : previewHero.accent },
    );
    shadowText(
        cmds,
        'hero-pass-title',
        52,
        m.actionY - Math.round(m.actionH * 0.21),
        previewHero.passiveTitle,
        16,
        heroMaxed ? COLORS.awakenBright : COLORS.brightGold,
        undefined,
        'left',
    );
    text(
        cmds,
        'hero-pass-lv',
        284,
        m.actionY - Math.round(m.actionH * 0.21),
        unlocked ? heroLvTag : `${previewHero.skills.length}专属技`,
        13,
        !unlocked ? previewHero.accent : heroAw > 0 ? COLORS.awakenBright : COLORS.muted,
        undefined,
        'right',
    );
    text(
        cmds,
        'hero-pass-desc',
        52,
        m.actionY + Math.round(m.actionH * 0.22),
        previewHero.skillSummary,
        13,
        COLORS.cream,
        undefined,
        'left',
    );

    // Middle-Right: Explicit Deploy / Unlock Button (x = 408, w = 176)
    const primaryLabel = isDeployed
        ? '已上阵 ✓'
        : unlocked
            ? '设为上阵'
            : `解锁 ${previewHero.unlockVisa}核心`;
    const primaryFill = isDeployed
        ? COLORS.goodFill
        : unlocked
            ? COLORS.ctaFill
            : canUnlock
                ? COLORS.ctaFill
                : COLORS.disabledFill;
    const primaryBorder = isDeployed
        ? COLORS.goodBorder
        : unlocked || canUnlock
            ? COLORS.ctaBorder
            : COLORS.disabledBorder;
    const primaryLip = isDeployed
        ? COLORS.goodLip
        : unlocked || canUnlock
            ? COLORS.ctaLip
            : COLORS.disabledLip;
    button(
        cmds,
        hits,
        hover,
        'deploy-hero',
        408,
        m.actionY,
        primaryLabel,
        176,
        m.actionH,
        primaryFill,
        primaryBorder,
        Math.round(lerp(16, 18, t)),
        {
            hi: isDeployed ? COLORS.goodHi : unlocked || canUnlock ? COLORS.ctaHi : COLORS.disabledHi,
            lip: primaryLip,
            lipHeight: 5,
            pad: 2,
            rivets: false,
        },
    );

    // Far-Right: Enter Hero Detail Modal
    const canHeroUp = unlocked && !heroMaxed && heroUpCost !== null && meta.rice >= heroUpCost;
    const canHeroAw = unlocked && heroMaxed && heroAwCost !== null && meta.visaCores >= heroAwCost;
    const detSub = !unlocked
        ? '查看技能 ▸'
        : canHeroAw
            ? '可觉醒 ▸'
            : canHeroUp
                ? '可升级 ▸'
                : '详情 ▸';
    const detFill = canHeroAw ? COLORS.awakenFill : canHeroUp ? COLORS.ctaFill : COLORS.activeFill;
    const detBorder = canHeroAw ? COLORS.awakenBorder : canHeroUp ? COLORS.ctaBorder : COLORS.cyanBright;
    const detLip = canHeroAw ? COLORS.awakenLip : canHeroUp ? COLORS.ctaLip : COLORS.activeLip;
    button(
        cmds,
        hits,
        hover,
        'open-hero-detail',
        596,
        m.actionY,
        '人物详情',
        176,
        m.actionH,
        detFill,
        detBorder,
        Math.round(lerp(17, 19, t)),
        {
            sub: detSub,
            subColor: canHeroAw ? COLORS.awakenHi : canHeroUp ? COLORS.ctaHi : COLORS.cyanBright,
            hi: canHeroAw ? COLORS.awakenHi : COLORS.ctaHi,
            lip: detLip,
            lipHeight: 5,
            pad: 2,
            rivets: false,
        },
    );

    // Left-Aligned Hero List Grid (3 columns × 2 rows, Left-Image / Right-Info cards)
    const cardW = 212;
    const cardH = m.cardH;
    for (let i = 0; i < HERO_DEFS.length; i++) {
        const item = HERO_DEFS[i];
        const col = i % 3;
        const row = Math.floor(i / 3);
        const x = 136 + col * 224;
        const y = row === 0 ? m.row0Y : m.row1Y;
        const itemUnlocked = isHeroUnlocked(meta, item.id);
        const itemCanUnlock = !itemUnlocked && meta.visaCores >= item.unlockVisa;
        const deployed = itemUnlocked && meta.selectedHero === item.id;
        const previewing = previewHero.id === item.id;
        const itemLv = getHeroLevel(meta, item.id);
        const itemAw = getHeroAwakenLevel(meta, item.id);
        const itemMaxed = itemUnlocked && itemLv >= item.maxLevel;
        const hot = isHot(hover, x, y, cardW, cardH);

        const fill = previewing
            ? COLORS.activeFill
            : deployed
                ? '#172c26'
                : !itemUnlocked
                    ? (hot ? COLORS.btnFill : COLORS.disabledFill)
                    : hot
                        ? COLORS.btnHover
                        : COLORS.btnFill;
        const border = previewing
            ? COLORS.brightGold
            : deployed
                ? COLORS.goodBorder
                : itemCanUnlock
                    ? COLORS.brightGold
                    : !itemUnlocked
                        ? COLORS.disabledBorder
                        : hot
                            ? COLORS.ctaHi
                            : item.accent;
        const lip = previewing ? COLORS.activeLip : deployed ? COLORS.goodLip : !itemUnlocked ? COLORS.disabledLip : COLORS.btnLip;

        framePlaque(
            cmds,
            `hero-card-${item.id}`,
            x,
            hot ? y - 1 : y,
            cardW,
            cardH,
            fill,
            border,
            previewing || hot ? COLORS.ctaHi : itemUnlocked ? item.accent : COLORS.disabledHi,
            { raised: true, lip, lipHeight: 5, rivets: true, rivetColor: border },
        );

        const wellS = Math.round(lerp(56, 78, t));
        const portX = Math.round(x - cardW * 0.5 + 14 + wellS * 0.5);
        raritySlot(
            cmds,
            `hero-cwell-${item.id}`,
            portX,
            y,
            wellS + 2,
            wellS + 2,
            previewing ? COLORS.brightGold : itemUnlocked ? item.accent : COLORS.disabledBorder,
            COLORS.well,
        );
        cmds.push({
            id: `hero-cart-${item.id}`,
            kind: 'image',
            x: portX,
            y,
            w: wellS,
            h: wellS,
            asset: item.asset,
            alpha: itemUnlocked ? 1 : 0.62,
        });

        const txtLeft = Math.round(portX + wellS * 0.5 + 14);
        shadowText(
            cmds,
            `hero-cname-${item.id}`,
            txtLeft,
            y - Math.round(cardH * 0.25),
            item.name,
            Math.round(lerp(18, 21, t)),
            previewing ? COLORS.brightGold : itemUnlocked ? COLORS.ink : COLORS.muted,
            undefined,
            'left',
        );
        const cardLvLabel = itemAw > 0 ? `觉${itemAw} LV.${itemLv}` : `LV.${itemLv}`;
        const cardSubLine = itemUnlocked
            ? `${item.skills.length}技 · ${cardLvLabel}`
            : `${item.skills.length}技 · ${item.unlockVisa}核心`;
        text(
            cmds,
            `hero-crole-${item.id}`,
            txtLeft,
            y + Math.round(cardH * 0.02),
            cardSubLine,
            13,
            !itemUnlocked
                ? (itemCanUnlock ? COLORS.brightGold : COLORS.dim)
                : itemAw > 0
                    ? COLORS.awakenBright
                    : previewing
                        ? COLORS.ctaHi
                        : COLORS.muted,
            undefined,
            'left',
        );
        const tagText = deployed
            ? '已上阵 ✓'
            : !itemUnlocked
                ? (itemCanUnlock ? '可解锁 ▸' : '未解锁')
                : itemMaxed
                    ? '可觉醒'
                    : item.role;
        const tagCol = deployed
            ? COLORS.goodBright
            : !itemUnlocked
                ? (itemCanUnlock ? COLORS.brightGold : COLORS.badBright)
                : itemMaxed
                    ? COLORS.awakenBright
                    : item.accent;
        text(
            cmds,
            `hero-cstat-${item.id}`,
            txtLeft,
            y + Math.round(cardH * 0.27),
            tagText,
            13,
            tagCol,
            undefined,
            'left',
        );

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
    const testFill = isLegacyModel ? COLORS.awakenFill : testHot ? COLORS.btnHover : '#3c3e45';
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

    const testWellS = Math.round(lerp(52, 68, t));
    const testIcoX = Math.round(testX - cardW * 0.5 + 14 + testWellS * 0.5);
    raritySlot(cmds, 'hero-model-test-well', testIcoX, testY, testWellS + 2, testWellS + 2, isLegacyModel ? COLORS.awakenBorder : COLORS.cyan, COLORS.well);
    pushIcon(
        cmds,
        'hero-model-test-ico',
        'dice',
        testIcoX,
        testY,
        isLegacyModel ? COLORS.awakenBright : COLORS.brightGold,
        cardH >= 132 ? 2.8 : 2.3,
    );

    const testTxtLeft = Math.round(testIcoX + testWellS * 0.5 + 12);
    shadowText(
        cmds,
        'hero-model-test-title',
        testTxtLeft,
        testY - Math.round(cardH * 0.22),
        isLegacyModel ? '切回新版' : '切回原版',
        Math.round(lerp(18, 20, t)),
        testHot ? COLORS.brightGold : COLORS.ink,
        undefined,
        'left',
    );
    text(
        cmds,
        'hero-model-test-sub',
        testTxtLeft,
        testY + Math.round(cardH * 0.04),
        '模型对比',
        13,
        isLegacyModel ? COLORS.awakenHi : COLORS.cyanBright,
        undefined,
        'left',
    );
    text(
        cmds,
        'hero-model-test-stat',
        testTxtLeft,
        testY + Math.round(cardH * 0.27),
        isLegacyModel ? '当前：原版模型' : '当前：新版高精',
        12,
        isLegacyModel ? COLORS.awakenBright : COLORS.brightGold,
        undefined,
        'left',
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

