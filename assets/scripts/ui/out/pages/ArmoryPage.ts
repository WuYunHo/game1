import type { DrawCommand } from '../../combat/ZombieGatePresentation';
import {
    ACHIEVEMENT_DEFS, ARMORY_DEFS, BLESSING_DEFS, BLESSING_REROLL_RICE,
    HEAT_AFFIX_DEFS, HERO_DEFS, STAGES_PER_CHAPTER, TALENT_DEFS, VISA_CHARGE_MAX,
    computeMetaOverview, computeNextGoalHint, getArmoryDef, getHeroDef,
    getMaxUnlockedStage, getStageChapterList, getStageDef, getStageTheme,
    getTalentUpgradeCost, getWeaponAwakenCost, getWeaponAwakenLevel, getWeaponLevel,
    getWeaponLevelMuls, getWeaponUpgradeCost, isStageCleared, isStageUnlocked,
    isWeaponUnlocked, type MetaSave,
} from '../../../meta/index';
import { OUT_UI, type OutOfMatchHit, type OutOfMatchState } from '../OutOfMatchTypes';
import { getSafeAreaInsets, type SafeAreaInsets } from '../../SafeArea';
import {
    COLORS, GUN_ICONS, TALENT_ICON_MAP, button, extraH, framePlaque,
    hasAffordableGoal, heroDeckMetrics, heroShowcaseViewport, isHot, layoutT,
    lerp, lobbyDeckMetrics, pushIcon, segmentedBar, shadowText, stationHeader,
    text, weaponShowcaseViewport,
} from '../OutOfMatchWidgets';
export function weaponsPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    state: OutOfMatchState,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const deployedWeapon = getArmoryDef(meta.selectedWeapon);
    const previewWeapon = getArmoryDef(state.previewWeaponId ?? meta.selectedWeapon);
    const unlocked = isWeaponUnlocked(meta, previewWeapon.id);
    const isEquipped = previewWeapon.id === deployedWeapon.id;
    const lv = getWeaponLevel(meta, previewWeapon.id);
    const awaken = getWeaponAwakenLevel(meta, previewWeapon.id);
    const upCost = getWeaponUpgradeCost(meta, previewWeapon.id);
    const awakenCost = getWeaponAwakenCost(meta, previewWeapon.id);
    const maxed = unlocked && upCost === null;
    const live3d = state.hasLive3dBackdrop === true;

    const lvTag = awaken > 0 ? `觉${awaken} LV.${lv}/${previewWeapon.maxLevel}` : `LV.${lv}/${previewWeapon.maxLevel}`;
    const subtitle = isEquipped
        ? `当前装备：${deployedWeapon.name} · ${deployedWeapon.codename}（${lvTag}）`
        : `预览中：${previewWeapon.name} · 核心解锁 / 米饭强化 / 满级核心觉醒`;
    stationHeader(cmds, '武器主界面', subtitle, 136, 58, safe);

    const overview = computeMetaOverview(meta, undefined, previewWeapon.id);
    const m = heroDeckMetrics(h, safe);
    const vp = weaponShowcaseViewport(h, safe);
    const t = m.t;

    // Floating corner status badges in the open upper 3D showcase stage (recessed, non-clickable)
    const badgeY = vp.y0 + 30;
    framePlaque(
        cmds,
        'wp-role-pill',
        136,
        badgeY,
        200,
        44,
        COLORS.readoutFill,
        awaken > 0 ? COLORS.awakenBorder : previewWeapon.color,
        awaken > 0 ? COLORS.awakenHi : previewWeapon.color,
        { alpha: 0.90, raised: false },
    );
    shadowText(cmds, 'wp-name', 136, badgeY - 9, `${previewWeapon.name} · ${previewWeapon.codename}`, 16, COLORS.ink);
    text(cmds, 'wp-role-txt', 136, badgeY + 12, `${previewWeapon.role} · ${lvTag}`, 13, awaken > 0 ? COLORS.awakenBright : previewWeapon.color);

    framePlaque(
        cmds,
        'wp-active-pill',
        584,
        badgeY,
        200,
        44,
        isEquipped ? '#143828' : unlocked ? COLORS.readoutFill : '#2a1d2e',
        isEquipped ? COLORS.goodBorder : unlocked ? COLORS.cyanBright : COLORS.brightGold,
        isEquipped ? COLORS.goodHi : COLORS.cyanBright,
        { alpha: 0.90, raised: false },
    );
    const statusLabel = isEquipped
        ? '当前装备 ✓'
        : unlocked
            ? '已解锁 · 可装备'
            : `未解锁 · ${previewWeapon.unlockVisa}核心`;
    const statusColor = isEquipped
        ? COLORS.goodBright
        : unlocked
            ? COLORS.cyanBright
            : COLORS.brightGold;
    shadowText(cmds, 'wp-active-txt', 584, badgeY - 9, statusLabel, 15, statusColor);
    text(cmds, 'wp-vp-hint', 584, badgeY + 12, '左右拖动 360° 预览', 12, COLORS.muted);

    if (!live3d) {
        cmds.push({
            id: 'wp-port-aura',
            kind: 'ellipse',
            x: vp.x,
            y: vp.y1 - Math.round(lerp(22, 36, t)),
            w: Math.round(lerp(196, 256, t)),
            h: Math.round(lerp(36, 48, t)),
            fill: previewWeapon.color,
            alpha: 0.28,
        });
    }

    // Lower Command Deck: Telemetry Strip + Trait & Dual Action Buttons + Left-Aligned 5 Meme Weapon Grid
    framePlaque(cmds, 'wp-stat-strip', 360, m.stripY, 648, m.stripH, COLORS.readoutFill, COLORS.readoutBorder, previewWeapon.color, { alpha: 0.94, raised: false });
    const basePellets = 1 + (previewWeapon.pelletsBonus ?? 0);
    const stats: Array<[string, string]> = [
        [awaken > 0 ? `觉${awaken} LV.${lv}/${previewWeapon.maxLevel}` : `强化 LV.${lv}/${previewWeapon.maxLevel}`, awaken > 0 ? COLORS.awakenBright : previewWeapon.color],
        [`火力 ×${overview.damageMul.toFixed(2)}`, COLORS.brightGold],
        [`间隔 ×${overview.intervalMul.toFixed(2)}`, COLORS.cyanBright],
        [`射程 ${overview.fireRange.toFixed(1)}格 · ${basePellets}弹起`, COLORS.goodBright],
    ];
    for (let i = 0; i < stats.length; i++) {
        const [label, col] = stats[i];
        const sx = 122 + i * 158;
        text(cmds, `wp-stat-${i}`, sx, m.stripY, label, 14, col);
    }

    // Left: Recessed Meme Weapon Trait Plaque (x = 172, w = 272 -> [36, 308])
    framePlaque(
        cmds,
        'wp-pass-box',
        172,
        m.actionY,
        272,
        m.actionH,
        COLORS.readoutFill,
        maxed ? COLORS.awakenBorder : COLORS.gold,
        maxed ? COLORS.awakenHi : COLORS.brightGold,
        { raised: false, rivets: true, rivetColor: maxed ? COLORS.awakenBorder : previewWeapon.color },
    );
    shadowText(
        cmds,
        'wp-pass-title',
        172,
        m.actionY - Math.round(m.actionH * 0.22),
        awaken > 0 ? `梗技 · ${previewWeapon.passiveTitle} (觉${awaken})` : `梗技 · ${previewWeapon.passiveTitle}`,
        15,
        maxed ? COLORS.awakenBright : COLORS.brightGold,
    );
    text(
        cmds,
        'wp-pass-desc',
        172,
        m.actionY + Math.round(m.actionH * 0.22),
        maxed ? '觉醒: 伤+28% 射速+5% 重置LV.1' : previewWeapon.shortTrait,
        13,
        maxed ? COLORS.awakenHi : COLORS.cream,
    );

    // Middle-Right: Unlock / Equip Primary Button (x = 412, w = 176 -> hit [322, 502])
    const canUnlock = !unlocked && meta.visaCores >= previewWeapon.unlockVisa;
    const primaryLabel = isEquipped
        ? '已装备 ✓'
        : unlocked
            ? `装备 · ${previewWeapon.name}`
            : `解锁 ${previewWeapon.unlockVisa}核心`;
    const primaryFill = isEquipped
        ? COLORS.goodFill
        : unlocked
            ? COLORS.ctaFill
            : canUnlock
                ? COLORS.activeFill
                : COLORS.disabledFill;
    const primaryBorder = isEquipped
        ? COLORS.goodBorder
        : unlocked
            ? COLORS.ctaBorder
            : canUnlock
                ? COLORS.brightGold
                : COLORS.disabledBorder;
    const primaryLip = isEquipped
        ? COLORS.goodLip
        : unlocked
            ? COLORS.ctaLip
            : canUnlock
                ? COLORS.activeLip
                : COLORS.disabledLip;
    button(
        cmds,
        hits,
        hover,
        'weapon-primary',
        412,
        m.actionY,
        primaryLabel,
        176,
        m.actionH,
        primaryFill,
        primaryBorder,
        Math.round(lerp(16, 18, t)),
        {
            hi: isEquipped ? COLORS.goodHi : COLORS.ctaHi,
            lip: primaryLip,
            lipHeight: 5,
            pad: 2,
            rivets: false,
        },
    );

    // Far-Right: Rice Upgrade / VISA Awaken Button (x = 598, w = 172 -> hit [510, 686])
    const canUp = unlocked && upCost !== null && meta.rice >= upCost;
    const canAwaken = maxed && awakenCost !== null && meta.visaCores >= awakenCost;
    const upHitId = maxed ? 'weapon-awaken' : 'weapon-upgrade';
    const upLabel = !unlocked
        ? '需先解锁'
        : !maxed
            ? `强化 ${upCost}米`
            : awakenCost === null
                ? '已满觉 ✓'
                : `觉醒 ${awakenCost}核心`;
    const upFill = !unlocked
        ? COLORS.disabledFill
        : !maxed
            ? (canUp ? COLORS.ctaFill : COLORS.badFill)
            : awakenCost === null
                ? COLORS.goodFill
                : canAwaken
                    ? COLORS.awakenFill
                    : COLORS.badFill;
    const upBorder = !unlocked
        ? COLORS.disabledBorder
        : !maxed
            ? (canUp ? COLORS.ctaBorder : COLORS.badBorder)
            : awakenCost === null
                ? COLORS.goodBorder
                : canAwaken
                    ? COLORS.awakenBorder
                    : COLORS.badBorder;
    const upLip = !unlocked
        ? COLORS.disabledLip
        : !maxed
            ? (canUp ? COLORS.ctaLip : COLORS.badLip)
            : awakenCost === null
                ? COLORS.goodLip
                : canAwaken
                    ? COLORS.awakenLip
                    : COLORS.badLip;
    const upHi = maxed && canAwaken ? COLORS.awakenHi : undefined;
    button(
        cmds,
        hits,
        hover,
        upHitId,
        598,
        m.actionY,
        upLabel,
        172,
        m.actionH,
        upFill,
        upBorder,
        Math.round(lerp(16, 18, t)),
        {
            hi: upHi,
            lip: upLip,
            lipHeight: 5,
            pad: 2,
            rivets: false,
        },
    );

    // Left-Aligned 5 Meme Weapon Cards Grid (Row 0 = 0..2, Row 1 = 3..4 left-aligned!)
    const cardW = 204;
    const cardH = m.cardH;
    for (let i = 0; i < ARMORY_DEFS.length; i++) {
        const item = ARMORY_DEFS[i];
        const col = i % 3;
        const row = Math.floor(i / 3);
        const x = 136 + col * 224;
        const y = row === 0 ? m.row0Y : m.row1Y;
        const itemUnlocked = isWeaponUnlocked(meta, item.id);
        const itemEquipped = deployedWeapon.id === item.id;
        const previewing = previewWeapon.id === item.id;
        const itemLv = getWeaponLevel(meta, item.id);
        const itemAwaken = getWeaponAwakenLevel(meta, item.id);
        const itemMaxed = itemUnlocked && itemLv >= item.maxLevel;
        const hot = isHot(hover, x, y, cardW, cardH);

        const fill = previewing
            ? COLORS.activeFill
            : itemEquipped
                ? '#173b36'
                : hot
                    ? COLORS.btnHover
                    : itemUnlocked
                        ? COLORS.btnFill
                        : COLORS.disabledFill;
        const border = previewing
            ? COLORS.brightGold
            : itemEquipped
                ? COLORS.goodBorder
                : hot
                    ? COLORS.ctaHi
                    : itemUnlocked
                        ? item.color
                        : COLORS.disabledBorder;
        const lip = previewing
            ? COLORS.activeLip
            : itemEquipped
                ? COLORS.goodLip
                : itemUnlocked
                    ? COLORS.btnLip
                    : COLORS.disabledLip;

        framePlaque(
            cmds,
            `wp-card-${item.id}`,
            x,
            hot ? y - 1 : y,
            cardW,
            cardH,
            fill,
            border,
            previewing || hot ? COLORS.ctaHi : item.color,
            { raised: true, lip, lipHeight: 5, rivets: true, rivetColor: border },
        );

        const pillH = 24;
        const pillY = y + cardH * 0.5 - 16;
        const bodyCenterY = Math.round((y - cardH * 0.5 + (pillY - pillH * 0.5)) * 0.5);
        const wellS = Math.round(lerp(52, 74, t));
        const portX = x - Math.round(lerp(58, 54, t));
        cmds.push({ id: `wp-cwell-${item.id}`, kind: 'rect', x: portX, y: bodyCenterY, w: wellS + 6, h: wellS + 6, fill: COLORS.well, radius: 0 });
        cmds.push({ id: `wp-crim-${item.id}`, kind: 'rect', x: portX, y: bodyCenterY - wellS * 0.5 - 1, w: wellS + 2, h: 3, fill: itemUnlocked ? item.color : COLORS.disabledBorder, radius: 0 });
        cmds.push({
            id: `wp-cart-${item.id}`,
            kind: 'image',
            x: portX,
            y: bodyCenterY,
            w: wellS,
            h: wellS,
            asset: item.asset,
            alpha: itemUnlocked || previewing ? 1 : 0.65,
        });

        const txtX = x + Math.round(lerp(32, 36, t));
        shadowText(cmds, `wp-cname-${item.id}`, txtX, bodyCenterY - Math.round(lerp(13, 18, t)), item.name, Math.round(lerp(18, 21, t)), previewing ? COLORS.brightGold : itemUnlocked ? COLORS.ink : COLORS.muted);
        const cardRoleLabel = itemUnlocked
            ? (itemAwaken > 0 ? `觉${itemAwaken} LV.${itemLv}` : `${item.role} LV.${itemLv}`)
            : `${item.unlockVisa}核心解锁`;
        text(cmds, `wp-crole-${item.id}`, txtX, bodyCenterY + Math.round(lerp(12, 10, t)), cardRoleLabel, 13, previewing ? COLORS.ctaHi : itemAwaken > 0 ? COLORS.awakenBright : itemUnlocked ? COLORS.muted : COLORS.brightGold);
        if (cardH >= 132) {
            text(cmds, `wp-ccode-${item.id}`, txtX, bodyCenterY + 30, item.codename, 12, COLORS.dim);
        }

        const pillFill = itemEquipped ? '#143828' : previewing ? '#6e4910' : itemMaxed ? '#36194f' : COLORS.well;
        const pillBorder = itemEquipped ? COLORS.goodBorder : previewing ? COLORS.brightGold : itemMaxed ? COLORS.awakenBorder : itemUnlocked ? item.color : COLORS.disabledBorder;
        const pillText = itemEquipped
            ? (itemMaxed ? '已装备 · 可觉醒' : '已装备 ✓')
            : previewing
                ? '预览中'
                : itemMaxed
                    ? '满级可觉醒'
                    : itemUnlocked
                        ? item.shortTrait
                        : `需 ${item.unlockVisa} VISA核心`;
        const pillCol = itemEquipped
            ? COLORS.goodBright
            : previewing
                ? COLORS.brightGold
                : itemMaxed
                    ? COLORS.awakenBright
                    : itemUnlocked
                        ? item.color
                        : COLORS.dim;
        framePlaque(
            cmds,
            `wp-cpill-${item.id}`,
            x,
            pillY,
            182,
            pillH,
            pillFill,
            pillBorder,
            COLORS.ink,
            { raised: false },
        );
        text(cmds, `wp-cstat-${item.id}`, x, pillY, pillText, 13, pillCol);

        hits.push({
            id: `preview-weapon-${item.id}`,
            x0: x - cardW * 0.5 - 2,
            x1: x + cardW * 0.5 + 2,
            y0: y - cardH * 0.5 - 3,
            y1: y + cardH * 0.5 + 3,
        });
    }
}

