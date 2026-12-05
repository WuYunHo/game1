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
    COLORS, GUN_ICONS, TALENT_ICON_MAP, button, extraH, framePlaque,
    hasAffordableGoal, heroDeckMetrics, heroShowcaseViewport, isHot, layoutT,
    lerp, lobbyDeckMetrics, pushIcon, raritySlot, sectionDivider, segmentedBar,
    shadowText, stationHeader, text, usableHeight, weaponShowcaseViewport,
} from '../OutOfMatchWidgets';
export function stagesPage(
    cmds: DrawCommand[],
    hits: OutOfMatchHit[],
    hover: { x: number; y: number } | null,
    meta: MetaSave,
    stagePage: number | undefined,
    h: number,
    safe: Readonly<SafeAreaInsets> = getSafeAreaInsets(),
) {
    const overview = computeMetaOverview(meta);
    const maxUnlocked = getMaxUnlockedStage(meta);
    const maxPage = Math.floor((maxUnlocked - 1) / STAGES_PER_CHAPTER) + 1;
    const defaultPage = Math.floor((meta.selectedStage - 1) / STAGES_PER_CHAPTER);
    const pageIdx = Math.max(0, Math.min(maxPage, stagePage ?? defaultPage));
    const chapterStages = getStageChapterList(pageIdx);
    const firstId = chapterStages[0].id;
    const lastId = chapterStages[chapterStages.length - 1].id;
    const chapterTheme = getStageTheme(firstId);
    const selectedDef = getStageDef(meta.selectedStage);
    const t = layoutT(usableHeight(h, safe));

    stationHeader(
        cmds,
        `深海推图 · 第 ${pageIdx + 1} 区`,
        '通关当前关自动解锁下一关 · 每关全服固定同图',
        144,
        68,
        safe,
    );

    // Chapter pager bar
    const chapY = 200 + safe.top;
    const chapH = 44;
    const canPrev = pageIdx > 0;
    const canNext = pageIdx < maxPage;
    button(
        cmds,
        hits,
        hover,
        'stage-page-prev',
        84,
        chapY,
        '◀ 上区',
        96,
        chapH,
        canPrev ? COLORS.btnFill : COLORS.disabledFill,
        canPrev ? COLORS.btnBorder : COLORS.disabledBorder,
        16,
        { pad: 2, rivets: false, disabled: !canPrev },
    );
    framePlaque(
        cmds,
        'stg-chap-plaque',
        360,
        chapY,
        436,
        chapH,
        COLORS.readoutFill,
        chapterTheme.accent,
        chapterTheme.accent,
        { raised: false },
    );
    shadowText(
        cmds,
        'stg-chap-title',
        360,
        chapY,
        `第 ${firstId}-${lastId} 关 · ${chapterStages[0].themeName}（${chapterTheme.tag}）`,
        17,
        COLORS.ink,
    );
    button(
        cmds,
        hits,
        hover,
        'stage-page-next',
        636,
        chapY,
        '下区 ▶',
        96,
        chapH,
        canNext ? COLORS.btnFill : COLORS.disabledFill,
        canNext ? COLORS.btnBorder : COLORS.disabledBorder,
        16,
        { pad: 2, rivets: false, disabled: !canNext },
    );

    // 5-stage horizontal selector row for current chapter
    const nodeH = Math.round(lerp(82, 108, t));
    const nodeY = safe.top + Math.round(lerp(274, 294, t));
    const nodeW = 120;
    cmds.push({ id: 'stg-rail-bg', kind: 'rect', x: 360, y: nodeY, w: 540, h: 8, fill: '#0b1220', radius: 0 });
    cmds.push({ id: 'stg-rail-core', kind: 'rect', x: 360, y: nodeY, w: 536, h: 2, fill: '#00f0ff', alpha: 0.72, radius: 0 });

    for (let i = 0; i < chapterStages.length; i++) {
        const s = chapterStages[i];
        const x = 96 + i * 132;
        const unlocked = isStageUnlocked(meta, s.id);
        const cleared = isStageCleared(meta, s.id);
        const selected = meta.selectedStage === s.id;
        const hot = isHot(hover, x, nodeY, nodeW, nodeH);

        const fill = selected
            ? COLORS.activeFill
            : cleared
                ? '#172c26'
                : unlocked
                    ? COLORS.btnFill
                    : COLORS.disabledFill;
        const border = selected || hot
            ? COLORS.brightGold
            : s.isMilestone && unlocked
                ? COLORS.ctaBorder
                : cleared
                    ? COLORS.goodBorder
                    : unlocked
                        ? COLORS.btnBorder
                        : COLORS.disabledBorder;
        const lip = selected ? COLORS.activeLip : unlocked ? COLORS.btnLip : COLORS.disabledLip;

        framePlaque(
            cmds,
            `stg-card-${s.id}`,
            x,
            hot ? nodeY - 1 : nodeY,
            nodeW,
            nodeH,
            fill,
            border,
            selected || hot ? COLORS.ctaHi : s.isMilestone ? COLORS.brightGold : COLORS.btnHi,
            { raised: true, lip, lipHeight: 5, rivets: s.isMilestone },
        );

        const tagY = nodeY - Math.round(nodeH * 0.30);
        text(
            cmds,
            `stg-tag-${s.id}`,
            x,
            tagY,
            s.isMilestone ? '★ 节点守关' : `第 ${s.id} 关`,
            13,
            s.isMilestone ? COLORS.brightGold : unlocked ? COLORS.cyanBright : COLORS.dim,
        );

        shadowText(
            cmds,
            `stg-num-${s.id}`,
            x,
            nodeY + 1,
            s.id < 10 ? `0${s.id}` : String(s.id),
            Math.round(lerp(24, 28, t)),
            selected ? COLORS.brightGold : unlocked ? COLORS.ink : COLORS.dim,
        );

        const stY = nodeY + Math.round(nodeH * 0.32);
        const statusTxt = selected
            ? '出战中'
            : cleared
                ? '已通关 ✓'
                : unlocked
                    ? '可挑战'
                    : '未解锁';
        const statusCol = selected
            ? COLORS.brightGold
            : cleared
                ? COLORS.goodBright
                : unlocked
                    ? COLORS.cyanBright
                    : COLORS.dim;
        text(cmds, `stg-stat-${s.id}`, x, stY, statusTxt, 13, statusCol);

        hits.push({
            id: `stage-action-${s.id}`,
            x0: x - nodeW * 0.5 - 2,
            x1: x + nodeW * 0.5 + 2,
            y0: nodeY - nodeH * 0.5 - 3,
            y1: nodeY + nodeH * 0.5 + 3,
        });
    }

    // Selected stage detail plaque (My Heroes Boss / Dungeon Stage Card with 4 corner soul-flames)
    const detailH = Math.round(lerp(114, 148, t));
    const detailY = nodeY + Math.round(nodeH * 0.5 + detailH * 0.5 + lerp(16, 24, t));
    framePlaque(
        cmds,
        'stg-detail',
        360,
        detailY,
        648,
        detailH,
        COLORS.navy,
        selectedDef.isMilestone ? COLORS.brightGold : COLORS.arcane,
        selectedDef.isMilestone ? COLORS.ctaHi : COLORS.arcaneBright,
        {
            raised: false,
            rivets: true,
            rivetColor: selectedDef.isMilestone ? COLORS.brightGold : COLORS.arcaneBright,
            soulFlames: true,
            flameTone: selectedDef.isMilestone ? 'gold' : 'cyan',
        },
    );

    const showJump = meta.selectedStage !== maxUnlocked || pageIdx !== Math.floor((maxUnlocked - 1) / STAGES_PER_CHAPTER);
    const titleY = detailY - Math.round(detailH * 0.28);
    shadowText(
        cmds,
        'stg-det-title',
        showJump ? 266 : 360,
        titleY,
        `${selectedDef.fullTitle} · ${selectedDef.themeTag}`,
        Math.round(lerp(19, 22, t)),
        selectedDef.isMilestone ? COLORS.brightGold : COLORS.ink,
    );
    if (showJump) {
        button(
            cmds,
            hits,
            hover,
            'stage-go-latest',
            596,
            titleY,
            `跳至第${maxUnlocked}关`,
            148,
            34,
            COLORS.ctaFill,
            COLORS.ctaBorder,
            14,
            { pad: 2, rivets: false, lipHeight: 3 },
        );
    }

    const specY = detailY + Math.round(detailH * 0.03);
    cmds.push({ id: 'stg-det-well', kind: 'rect', x: 360, y: specY, w: 608, h: 30, fill: COLORS.well, alpha: 0.65, radius: 15 });
    text(
        cmds,
        'stg-det-spec',
        360,
        specY,
        `单局 ${selectedDef.duration}s · 基础难度 ×${selectedDef.baseDifficulty.toFixed(2)} · 米饭 ×${selectedDef.riceMul.toFixed(2)} · 首通 +${selectedDef.firstClearVisa}核心`,
        14,
        COLORS.cyanBright,
    );

    const ruleY = detailY + Math.round(detailH * 0.31);
    text(
        cmds,
        'stg-det-rule',
        360,
        ruleY,
        `全服固定同图 · 已通关 ${meta.highestClearedStage} 关 · 通关第 ${maxUnlocked} 关解锁第 ${maxUnlocked + 1} 关`,
        14,
        COLORS.muted,
    );

    const afxHdrY = detailY + Math.round(detailH * 0.5 + lerp(24, 34, t));
    sectionDivider(cmds, 'stg-affix-hdr', 360, afxHdrY, 640, '危险词条 · 叠加增伤与米饭倍率', COLORS.brightGold, COLORS.readoutBorder);

    const afxH = Math.round(lerp(72, 102, t));
    const afxStep = Math.round(lerp(84, 118, t));
    const afx0Y = afxHdrY + Math.round(lerp(50, 66, t));

    for (let i = 0; i < HEAT_AFFIX_DEFS.length; i++) {
        const a = HEAT_AFFIX_DEFS[i];
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = col === 0 ? 194 : 526;
        const y = afx0Y + row * afxStep;
        const on = meta.activeAffixes.indexOf(a.id) >= 0;
        const hot = isHot(hover, x, y, 312, afxH);

        framePlaque(
            cmds,
            `afx-${a.id}`,
            x,
            hot ? y - 1 : y,
            312,
            afxH,
            on ? COLORS.badFill : hot ? COLORS.btnHover : COLORS.btnFill,
            on ? COLORS.badBorder : hot ? COLORS.brightGold : COLORS.btnBorder,
            on ? COLORS.badHi : COLORS.btnHi,
            { raised: true, lip: on ? COLORS.badLip : COLORS.btnLip, lipHeight: 5, rivets: true, rivetColor: on ? COLORS.badBorder : COLORS.btnBorder },
        );
        raritySlot(cmds, `afx-well-${a.id}`, x - 116, y, 44, 44, on ? COLORS.badBorder : COLORS.readoutBorder, COLORS.well);
        pushIcon(cmds, `afx-ico-${a.id}`, 'skull', x - 116, y, on ? COLORS.badBright : COLORS.dim, 2.4);
        shadowText(cmds, `afx-name-${a.id}`, x - 20, y - 15, a.name, 19, on ? COLORS.brightGold : COLORS.ink);
        text(cmds, `afx-pct-${a.id}`, x + 104, y - 15, `+${a.riceBonusPct}%`, 15, COLORS.goodBright);
        text(cmds, `afx-desc-${a.id}`, x + 22, y + 16, a.desc, 14, COLORS.muted);
        hits.push({ id: `toggle-affix-${a.id}`, x0: x - 159, x1: x + 159, y0: y - afxH * 0.5 - 3, y1: y + afxH * 0.5 + 3 });
    }

    const footY = Math.min(h - safe.bottom - 148, afx0Y + afxStep + Math.round(afxH * 0.5 + lerp(36, 46, t)));
    framePlaque(cmds, 'stg-foot', 360, footY, 648, 46, COLORS.readoutFill, COLORS.gold, COLORS.brightGold, { raised: false });
    shadowText(
        cmds,
        'stg-foot-txt',
        360,
        footY,
        `综合难度 ×${overview.difficulty.toFixed(2)} · 综合米饭 ×${overview.riceMultiplier.toFixed(2)} · 最高通关 ${meta.highestClearedStage} 关`,
        16,
        COLORS.brightGold,
    );
}

