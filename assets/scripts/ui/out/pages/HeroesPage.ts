import type { DrawCommand } from '../../combat/ZombieGatePresentation';
import {
    ACHIEVEMENT_DEFS, ARMORY_DEFS, BLESSING_DEFS, BLESSING_REROLL_RICE,
    HEAT_AFFIX_DEFS, HERO_DEFS, STAGES_PER_CHAPTER, TALENT_DEFS, VISA_CHARGE_MAX,
    computeMetaOverview, computeNextGoalHint, getArmoryDef, getHeroDef,
    getMaxUnlockedStage, getStageChapterList, getStageDef, getStageTheme,
    getTalentUpgradeCost, getWeaponLevel, getWeaponLevelMuls, getWeaponUpgradeCost,
    isStageCleared, isStageUnlocked, isWeaponUnlocked,
    type HeroId, type MetaSave,
} from '../../../meta/index';
import type { OutOfMatchIconKind } from '../OutOfMatchIcons';
import { OUT_UI, type OutOfMatchHit, type OutOfMatchState } from '../OutOfMatchTypes';
import {
    COLORS, GUN_ICONS, TALENT_ICON_MAP, button, extraH, framePlaque,
    hasAffordableGoal, heroDeckMetrics, heroShowcaseViewport, isHot, layoutT,
    lerp, lobbyDeckMetrics, pushIcon, segmentedBar, shadowText, stationHeader,
    text, weaponShowcaseViewport,
} from '../OutOfMatchWidgets';
export function heroSubTabs(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    activeTab: 'roster' | 'talents',
    previewHeroId?: HeroId,
) {
    const deployed = getHeroDef(meta.selectedHero);
    const preview = getHeroDef(previewHeroId ?? meta.selectedHero);
    const subtitle = activeTab === 'roster'
        ? (preview.id === deployed.id
            ? `当前上阵：${deployed.name} · ${deployed.codename}（${deployed.role}）`
            : `预览中：${preview.name} · 当前上阵：${deployed.name}`)
        : `当前上阵：${deployed.name} · 消耗米饭永久强化，随时免费洗点`;
    stationHeader(cmds, '英雄主界面', subtitle, 138, 60);

    const tabY = 198;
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
) {
    const previewHero = getHeroDef(state.previewHeroId ?? meta.selectedHero);
    const isDeployed = previewHero.id === meta.selectedHero;
    const live3d = state.hasLive3dBackdrop === true;
    heroSubTabs(cmds, hits, hover, meta, 'roster', previewHero.id);

    const weapon = getArmoryDef(meta.equippedWeapon);
    const overview = computeMetaOverview(meta, previewHero.id);
    const m = heroDeckMetrics(h);
    const vp = heroShowcaseViewport(h);
    const t = m.t;

    // Lobby-style floating corner badges in the open upper 3D showcase stage (non-clickable)
    const badgeY = vp.y0 + 30;
    framePlaque(
        cmds,
        'hero-role-pill',
        128,
        badgeY,
        184,
        44,
        COLORS.readoutFill,
        previewHero.accent,
        previewHero.accent,
        { alpha: 0.90, raised: false },
    );
    shadowText(cmds, 'hero-name', 128, badgeY - 9, `${previewHero.name} · ${previewHero.codename}`, 16, COLORS.ink);
    text(cmds, 'hero-role-txt', 128, badgeY + 12, previewHero.role, 13, previewHero.accent);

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

    // Lower Command Deck (Lobby-style): Telemetry Strip + Passive & Deploy CTA + Left-Aligned Hero List
    framePlaque(cmds, 'hero-stat-strip', 360, m.stripY, 648, m.stripH, COLORS.readoutFill, COLORS.readoutBorder, COLORS.cyan, { alpha: 0.94, raised: false });
    const stats: Array<[string, string]> = [
        [`开局 ${overview.initialUnits}/${overview.maxUnits}`, COLORS.cyanBright],
        [`火力 ×${overview.damageMul.toFixed(2)}`, COLORS.brightGold],
        [`射程 ${overview.fireRange.toFixed(1)}格`, COLORS.goodBright],
        [`武装 ${weapon.name} LV.${overview.equippedWeaponLevel}`, weapon.color],
    ];
    for (let i = 0; i < stats.length; i++) {
        const [label, col] = stats[i];
        const sx = 122 + i * 158;
        text(cmds, `hero-stat-${i}`, sx, m.stripY, label, 14, col);
    }

    // Passive Readout (left) + Explicit Deploy ("上阵") Button (right)
    framePlaque(
        cmds,
        'hero-pass-box',
        228,
        m.actionY,
        384,
        m.actionH,
        COLORS.readoutFill,
        COLORS.gold,
        COLORS.brightGold,
        { raised: false, rivets: true, rivetColor: previewHero.accent },
    );
    shadowText(cmds, 'hero-pass-title', 228, m.actionY - Math.round(m.actionH * 0.22), `专属特性 · ${previewHero.passiveTitle}`, 16, COLORS.brightGold);
    text(cmds, 'hero-pass-desc', 228, m.actionY + Math.round(m.actionH * 0.22), previewHero.passiveDesc, 14, COLORS.cream);

    button(
        cmds,
        hits,
        hover,
        'deploy-hero',
        556,
        m.actionY,
        isDeployed ? '已上阵 ✓' : `设为上阵 · ${previewHero.name}`,
        252,
        m.actionH,
        isDeployed ? COLORS.goodFill : COLORS.ctaFill,
        isDeployed ? COLORS.goodBorder : COLORS.ctaBorder,
        Math.round(lerp(18, 21, t)),
        {
            hi: isDeployed ? COLORS.goodHi : COLORS.ctaHi,
            lip: isDeployed ? COLORS.goodLip : COLORS.ctaLip,
            lipHeight: 5,
            icon: isDeployed ? 'check' : 'play',
            iconColor: isDeployed ? COLORS.goodHi : COLORS.ctaHi,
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
        const hot = isHot(hover, x, y, cardW, cardH);

        const fill = previewing ? COLORS.activeFill : deployed ? '#173b36' : hot ? COLORS.btnHover : COLORS.btnFill;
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
        cmds.push({ id: `hero-cwell-${item.id}`, kind: 'rect', x: portX, y: bodyCenterY, w: wellS + 6, h: wellS + 6, fill: COLORS.well, radius: 0 });
        cmds.push({ id: `hero-crim-${item.id}`, kind: 'rect', x: portX, y: bodyCenterY - wellS * 0.5 - 1, w: wellS + 2, h: 3, fill: item.accent, radius: 0 });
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
        text(cmds, `hero-crole-${item.id}`, txtX, bodyCenterY + Math.round(lerp(12, 10, t)), item.role, 13, previewing ? COLORS.ctaHi : COLORS.muted);
        if (cardH >= 132) {
            text(cmds, `hero-ccode-${item.id}`, txtX, bodyCenterY + 30, item.codename, 12, COLORS.dim);
        }

        const pillFill = deployed ? '#143828' : previewing ? '#6e4910' : COLORS.well;
        const pillBorder = deployed ? COLORS.goodBorder : previewing ? COLORS.brightGold : item.accent;
        const pillText = deployed ? '已上阵 ✓' : previewing ? '预览中' : item.shortTrait;
        const pillCol = deployed ? COLORS.goodBright : previewing ? COLORS.brightGold : item.accent;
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
}

export function talentsPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    h: number,
) {
    heroSubTabs(cmds, hits, hover, meta, 'talents');
    const overview = computeMetaOverview(meta);
    const t = layoutT(h);

    const sumY = 250;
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

    const respecY = h - Math.round(lerp(154, 168, t));
    const gridTop = 280;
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
        const cost = getTalentUpgradeCost(meta, def.id);
        const maxed = cost === null;
        const affordable = cost !== null && meta.rice >= cost;
        const hot = isHot(hover, x, y, 312, cardH);

        const fill = maxed ? COLORS.goodFill : affordable ? COLORS.btnFill : COLORS.disabledFill;
        const border = hot ? COLORS.brightGold : maxed ? COLORS.goodBorder : affordable ? COLORS.ctaBorder : COLORS.disabledBorder;
        const lip = maxed ? COLORS.goodLip : affordable ? COLORS.btnLip : COLORS.disabledLip;

        framePlaque(
            cmds,
            `tal-${def.id}`,
            x,
            hot ? y - 1 : y,
            312,
            cardH,
            fill,
            border,
            hot ? COLORS.ctaHi : def.accent,
            { raised: true, lip, lipHeight: 5, rivets: true, rivetColor: border },
        );

        const topY = y - Math.round(cardH * 0.28);
        cmds.push({ id: `tal-well-${def.id}`, kind: 'rect', x: x - 114, y: topY, w: 44, h: 44, fill: COLORS.well, radius: 0 });
        pushIcon(cmds, `tal-ico-${def.id}`, TALENT_ICON_MAP[def.id], x - 114, topY, def.accent, 2.5);
        shadowText(cmds, `tal-name-${def.id}`, x - 18, topY, def.name, 21, COLORS.ink);
        text(cmds, `tal-lv-${def.id}`, x + 108, topY, `${lv}/${def.maxLevel}`, 16, def.accent);

        segmentedBar(cmds, `tal-bar-${def.id}`, x, y - 2, 276, 16, lv, def.maxLevel, def.accent);
        text(cmds, `tal-desc-${def.id}`, x, y + Math.round(cardH * 0.16), def.shortDesc, 15, COLORS.muted);

        const pillY = y + Math.round(cardH * 0.34);
        framePlaque(
            cmds,
            `tal-pill-${def.id}`,
            x,
            pillY,
            274,
            32,
            maxed ? '#103624' : affordable ? '#6e4910' : COLORS.well,
            maxed ? COLORS.goodBorder : affordable ? COLORS.ctaBorder : COLORS.disabledBorder,
            COLORS.ink,
            { raised: false },
        );
        text(
            cmds,
            `tal-cost-${def.id}`,
            x,
            pillY,
            maxed ? '已满级 ✓' : `升级 · ${cost} 米饭`,
            16,
            maxed ? COLORS.goodBright : affordable ? COLORS.brightGold : COLORS.badBright,
        );
        hits.push({
            id: `upgrade-talent-${def.id}`,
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
        '免费洗点（全额退还米饭）',
        460,
        52,
        COLORS.btnFill,
        COLORS.cyanBright,
        20,
        { icon: 'dice', iconColor: COLORS.cyanBright },
    );
}

