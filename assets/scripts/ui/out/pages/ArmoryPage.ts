import type { DrawCommand } from '../../combat/ZombieGatePresentation';
import {
    ARMORY_DEFS, getArmoryDef, getWeaponAwakenCost, getWeaponAwakenLevel,
    getWeaponLevel, getWeaponUpgradeCost, isWeaponUnlocked, type MetaSave,
} from '../../../meta/index';
import type { OutOfMatchHit, OutOfMatchState } from '../OutOfMatchTypes';
import { getSafeAreaInsets, type SafeAreaInsets } from '../../SafeArea';
import {
    COLORS, button, framePlaque, heroDeckMetrics, isHot, lerp, raritySlot,
    shadowText, stationHeader, text, weaponShowcaseViewport,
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

    const lvTag = awaken > 0 ? `觉${awaken} LV.${lv}` : `LV.${lv}/${previewWeapon.maxLevel}`;
    stationHeader(cmds, '武器库', `装备：${deployedWeapon.name} · 点卡牌查看详情`, 136, 58, safe);

    const m = heroDeckMetrics(h, safe);
    const vp = weaponShowcaseViewport(h, safe);
    const t = m.t;

    // Floating corner status badges in the open upper 3D showcase stage (non-clickable)
    const badgeY = vp.y0 + 32;
    framePlaque(
        cmds,
        'wp-role-pill',
        134,
        badgeY,
        192,
        50,
        COLORS.readoutFill,
        awaken > 0 ? COLORS.awakenBorder : previewWeapon.color,
        awaken > 0 ? COLORS.awakenHi : previewWeapon.color,
        { alpha: 0.90, raised: false },
    );
    shadowText(cmds, 'wp-name', 134, badgeY - 10, previewWeapon.name, 19, COLORS.ink);
    text(cmds, 'wp-role-txt', 134, badgeY + 13, `${previewWeapon.role} · ${lvTag}`, 13, awaken > 0 ? COLORS.awakenBright : previewWeapon.color);

    framePlaque(
        cmds,
        'wp-active-pill',
        598,
        badgeY,
        164,
        50,
        isEquipped ? COLORS.goodFill : COLORS.readoutFill,
        isEquipped ? COLORS.goodBorder : unlocked ? COLORS.cyanBright : COLORS.brightGold,
        isEquipped ? COLORS.goodHi : COLORS.cyanBright,
        { alpha: 0.92, raised: false },
    );
    const isTrial = !unlocked && state.trialWeaponId === previewWeapon.id;
    const statusLabel = isEquipped
        ? '已装备 ✓'
        : unlocked
            ? '已解锁'
            : isTrial
                ? '满阶试用中 ✓'
                : `${previewWeapon.unlockVisa}核心解锁`;
    const statusColor = isEquipped
        ? COLORS.goodBright
        : unlocked
            ? COLORS.cyanBright
            : isTrial
                ? COLORS.goodBright
                : COLORS.brightGold;
    shadowText(cmds, 'wp-active-txt', 598, badgeY - 10, statusLabel, 16, statusColor);
    text(cmds, 'wp-vp-hint', 598, badgeY + 13, '拖动旋转', 12, COLORS.muted);

    if (!live3d) {
        const pedY = vp.y1 - Math.round(lerp(24, 38, t));
        const pedW = Math.round(lerp(200, 260, t));
        const pedH = Math.round(lerp(72, 96, t));
        cmds.push({
            id: 'wp-port-aura',
            kind: 'image',
            asset: 'ui-glow-radial',
            x: vp.x,
            y: pedY,
            w: pedW + 44,
            h: pedH + 26,
            tint: previewWeapon.color,
            alpha: 0.40,
        });
        cmds.push({
            id: 'wp-port-rune',
            kind: 'image',
            asset: 'ui-floor-rune',
            x: vp.x,
            y: pedY,
            w: pedW,
            h: pedH,
            tint: previewWeapon.color,
            alpha: 0.72,
        });
    }

    // Lower Command Deck: Concise Trait Summary + Unlock/Equip & Weapon Detail Entry + Left-Image/Right-Info Grid
    framePlaque(
        cmds,
        'wp-pass-box',
        168,
        m.actionY,
        264,
        m.actionH,
        COLORS.readoutFill,
        maxed ? COLORS.awakenBorder : COLORS.gold,
        maxed ? COLORS.awakenHi : COLORS.brightGold,
        { raised: false, rivets: true, rivetColor: maxed ? COLORS.awakenBorder : previewWeapon.color },
    );
    shadowText(
        cmds,
        'wp-pass-title',
        52,
        m.actionY - Math.round(m.actionH * 0.21),
        previewWeapon.passiveTitle,
        16,
        maxed ? COLORS.awakenBright : COLORS.brightGold,
        undefined,
        'left',
    );
    text(
        cmds,
        'wp-pass-lv',
        284,
        m.actionY - Math.round(m.actionH * 0.21),
        unlocked ? lvTag : '未解锁',
        13,
        unlocked ? (awaken > 0 ? COLORS.awakenBright : COLORS.muted) : COLORS.brightGold,
        undefined,
        'right',
    );
    text(
        cmds,
        'wp-pass-desc',
        52,
        m.actionY + Math.round(m.actionH * 0.22),
        previewWeapon.shortTrait,
        14,
        COLORS.cream,
        undefined,
        'left',
    );

    // Middle-Right: Unlock / Equip Primary Button
    const canUnlock = !unlocked && meta.visaCores >= previewWeapon.unlockVisa;
    const primaryLabel = isEquipped
        ? '已装备 ✓'
        : unlocked
            ? '装备'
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
        408,
        m.actionY,
        primaryLabel,
        176,
        m.actionH,
        primaryFill,
        primaryBorder,
        Math.round(lerp(17, 19, t)),
        {
            hi: isEquipped ? COLORS.goodHi : COLORS.ctaHi,
            lip: primaryLip,
            lipHeight: 5,
            pad: 2,
            rivets: false,
        },
    );

    // Far-Right: Enter Weapon Detail Modal
    const canUp = unlocked && upCost !== null && meta.rice >= upCost;
    const canAwaken = maxed && awakenCost !== null && meta.visaCores >= awakenCost;
    const detSub = !unlocked
        ? '详情 ▸'
        : canAwaken
            ? '可觉醒 ▸'
            : canUp
                ? '可强化 ▸'
                : '详情 ▸';
    const detFill = canAwaken ? COLORS.awakenFill : canUp ? COLORS.ctaFill : COLORS.activeFill;
    const detBorder = canAwaken ? COLORS.awakenBorder : canUp ? COLORS.ctaBorder : COLORS.cyanBright;
    const detLip = canAwaken ? COLORS.awakenLip : canUp ? COLORS.ctaLip : COLORS.activeLip;
    button(
        cmds,
        hits,
        hover,
        'open-weapon-detail',
        596,
        m.actionY,
        '武器详情',
        176,
        m.actionH,
        detFill,
        detBorder,
        Math.round(lerp(17, 19, t)),
        {
            sub: detSub,
            subColor: canAwaken ? COLORS.awakenHi : canUp ? COLORS.ctaHi : COLORS.cyanBright,
            hi: canAwaken ? COLORS.awakenHi : COLORS.ctaHi,
            lip: detLip,
            lipHeight: 5,
            pad: 2,
            rivets: false,
        },
    );

    // Left-Aligned 5 Meme Weapon Cards Grid (Left-Image / Right-Info cards)
    const cardW = 212;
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
                ? COLORS.goodFill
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

        const wellS = Math.round(lerp(56, 78, t));
        const portX = Math.round(x - cardW * 0.5 + 14 + wellS * 0.5);
        raritySlot(cmds, `wp-cwell-${item.id}`, portX, y, wellS + 2, wellS + 2, itemUnlocked ? (previewing ? COLORS.brightGold : item.color) : COLORS.disabledBorder, COLORS.well);
        cmds.push({
            id: `wp-cart-${item.id}`,
            kind: 'image',
            x: portX,
            y,
            w: wellS,
            h: wellS,
            asset: item.asset,
            alpha: itemUnlocked || previewing ? 1 : 0.65,
        });

        const txtLeft = Math.round(portX + wellS * 0.5 + 14);
        shadowText(
            cmds,
            `wp-cname-${item.id}`,
            txtLeft,
            y - Math.round(cardH * 0.25),
            item.name,
            Math.round(lerp(18, 21, t)),
            previewing ? COLORS.brightGold : itemUnlocked ? COLORS.ink : COLORS.muted,
            undefined,
            'left',
        );
        const cardLvLabel = itemUnlocked
            ? (itemAwaken > 0 ? `觉${itemAwaken} LV.${itemLv}` : `LV.${itemLv}`)
            : `${item.unlockVisa}核心`;
        text(
            cmds,
            `wp-crole-${item.id}`,
            txtLeft,
            y + Math.round(cardH * 0.02),
            cardLvLabel,
            14,
            itemUnlocked ? (itemAwaken > 0 ? COLORS.awakenBright : previewing ? COLORS.ctaHi : COLORS.muted) : COLORS.brightGold,
            undefined,
            'left',
        );
        const itemTrial = !itemUnlocked && state.trialWeaponId === item.id;
        const tagText = itemEquipped
            ? '已装备 ✓'
            : itemMaxed
                ? '可觉醒'
                : itemUnlocked
                    ? item.role
                    : itemTrial
                        ? '本局试用 ✓'
                        : '未解锁';
        const tagCol = itemEquipped
            ? COLORS.goodBright
            : itemMaxed
                ? COLORS.awakenBright
                : itemUnlocked
                    ? item.color
                    : itemTrial
                        ? COLORS.brightGold
                        : COLORS.dim;
        text(
            cmds,
            `wp-cstat-${item.id}`,
            txtLeft,
            y + Math.round(cardH * 0.27),
            tagText,
            13,
            tagCol,
            undefined,
            'left',
        );

        hits.push({
            id: `preview-weapon-${item.id}`,
            x0: x - cardW * 0.5 - 2,
            x1: x + cardW * 0.5 + 2,
            y0: y - cardH * 0.5 - 3,
            y1: y + cardH * 0.5 + 3,
        });
    }
}
