import type { DrawCommand } from '../../combat/ZombieGatePresentation';
import {
    ACHIEVEMENT_DEFS, ARMORY_DEFS, BLESSING_DEFS, BLESSING_REROLL_RICE,
    HEAT_AFFIX_DEFS, HERO_DEFS, STAGES_PER_CHAPTER, TALENT_DEFS, VISA_CHARGE_MAX,
    computeMetaOverview, computeNextGoalHint, getArmoryDef, getDailyChallengeSpec, getHeroDef,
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
    lerp, lobbyDeckMetrics, pushCyberModalShell, pushIcon, raritySlot, sectionDivider, segmentedBar,
    shadowText, stationHeader, text, usableHeight, weaponShowcaseViewport,
} from '../OutOfMatchWidgets';

export function stagesModal(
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

    const m = pushCyberModalShell(
        cmds,
        hits,
        hover,
        'stg-modal',
        'stages-close',
        660,
        716,
        h,
        safe,
        { border: CYBER.cyan, accent: CYBER.gold },
    );
    const innerW = m.panelW - 44;
    const cx = m.cx;
    const my0 = m.y0;

    // Header
    cmds.push({ id: 'stg-modal-ribbon', kind: 'image', asset: 'ui-ribbon', x: cx, y: my0 + 36, w: 344, h: 46 });
    shadowText(cmds, 'stg-modal-title', cx, my0 + 36, `深海推图 · 第 ${pageIdx + 1} 区`, 24, CYBER.gold);
    text(cmds, 'stg-modal-sub', cx, my0 + 68, '通关当前关自动解锁下一关 · 每关全服固定同图', 13, COLORS.cyanBright);

    // Chapter pager bar
    const chapY = my0 + 104;
    const chapH = 38;
    const canPrev = pageIdx > 0;
    const canNext = pageIdx < maxPage;
    const pagerBtnW = 92;
    const chapMidW = innerW - pagerBtnW * 2 - 16;
    button(
        cmds,
        hits,
        hover,
        'stage-page-prev',
        cx - innerW * 0.5 + pagerBtnW * 0.5,
        chapY,
        '◀ 上区',
        pagerBtnW,
        chapH,
        canPrev ? COLORS.btnFill : COLORS.disabledFill,
        canPrev ? COLORS.btnBorder : COLORS.disabledBorder,
        15,
        { pad: 2, rivets: false, disabled: !canPrev },
    );
    framePlaque(
        cmds,
        'stg-chap-plaque',
        cx,
        chapY,
        chapMidW,
        chapH,
        COLORS.readoutFill,
        chapterTheme.accent,
        chapterTheme.accent,
        { raised: false },
    );
    shadowText(
        cmds,
        'stg-chap-title',
        cx,
        chapY,
        `第 ${firstId}-${lastId} 关 · ${chapterStages[0].themeName}（${chapterTheme.tag}）`,
        16,
        COLORS.ink,
    );
    button(
        cmds,
        hits,
        hover,
        'stage-page-next',
        cx + innerW * 0.5 - pagerBtnW * 0.5,
        chapY,
        '下区 ▶',
        pagerBtnW,
        chapH,
        canNext ? COLORS.btnFill : COLORS.disabledFill,
        canNext ? COLORS.btnBorder : COLORS.disabledBorder,
        15,
        { pad: 2, rivets: false, disabled: !canNext },
    );

    // 5-stage horizontal selector row
    const nodeY = my0 + 180;
    const nodeH = 88;
    const nodeGap = 10;
    const nodeW = Math.floor((innerW - nodeGap * 4) / 5);
    const firstNodeX = cx - innerW * 0.5 + nodeW * 0.5;
    cmds.push({ id: 'stg-rail-bg', kind: 'rect', x: cx, y: nodeY, w: innerW - 40, h: 6, fill: COLORS.well, radius: 3 });
    cmds.push({ id: 'stg-rail-core', kind: 'rect', x: cx, y: nodeY, w: innerW - 44, h: 2, fill: CYBER.cyan, alpha: 0.72, radius: 1 });

    for (let i = 0; i < chapterStages.length; i++) {
        const s = chapterStages[i];
        const x = Math.round(firstNodeX + i * (nodeW + nodeGap));
        const unlocked = isStageUnlocked(meta, s.id);
        const cleared = isStageCleared(meta, s.id);
        const selected = meta.selectedStage === s.id;
        const hot = isHot(hover, x, nodeY, nodeW, nodeH);

        const fill = selected
            ? COLORS.activeFill
            : cleared
                ? COLORS.goodFill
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

        text(
            cmds,
            `stg-tag-${s.id}`,
            x,
            nodeY - 27,
            s.isMilestone ? '★ 节点守关' : `第 ${s.id} 关`,
            12,
            s.isMilestone ? COLORS.brightGold : unlocked ? COLORS.cyanBright : COLORS.dim,
        );
        shadowText(
            cmds,
            `stg-num-${s.id}`,
            x,
            nodeY + 1,
            s.id < 10 ? `0${s.id}` : String(s.id),
            24,
            selected ? COLORS.brightGold : unlocked ? COLORS.ink : COLORS.dim,
        );
        const statusTxt = selected ? '出战中' : cleared ? '已通关 ✓' : unlocked ? '可挑战' : '未解锁';
        const statusCol = selected ? COLORS.brightGold : cleared ? COLORS.goodBright : unlocked ? COLORS.cyanBright : COLORS.dim;
        text(cmds, `stg-stat-${s.id}`, x, nodeY + 29, statusTxt, 12, statusCol);

        hits.push({
            id: `stage-action-${s.id}`,
            x0: x - nodeW * 0.5 - 2,
            x1: x + nodeW * 0.5 + 2,
            y0: nodeY - nodeH * 0.5 - 2,
            y1: nodeY + nodeH * 0.5 + 2,
        });
    }

    // Selected stage detail card
    const detailY = my0 + 298;
    const detailH = 116;
    framePlaque(
        cmds,
        'stg-detail',
        cx,
        detailY,
        innerW,
        detailH,
        COLORS.navy,
        selectedDef.isMilestone ? COLORS.brightGold : CYBER.cyanMid,
        selectedDef.isMilestone ? COLORS.ctaHi : CYBER.cyan,
        { raised: false, soulFlames: true },
    );

    const showJump = meta.selectedStage !== maxUnlocked || pageIdx !== Math.floor((maxUnlocked - 1) / STAGES_PER_CHAPTER);
    const titleY = detailY - 32;
    shadowText(
        cmds,
        'stg-det-title',
        showJump ? cx - 80 : cx,
        titleY,
        `${selectedDef.fullTitle} · ${selectedDef.themeTag}`,
        20,
        selectedDef.isMilestone ? COLORS.brightGold : COLORS.ink,
    );
    if (showJump) {
        button(
            cmds,
            hits,
            hover,
            'stage-go-latest',
            cx + innerW * 0.5 - 82,
            titleY,
            `跳至第${maxUnlocked}关`,
            140,
            32,
            COLORS.ctaFill,
            COLORS.ctaBorder,
            13,
            { pad: 2, rivets: false, lipHeight: 3 },
        );
    }

    const specY = detailY + 3;
    cmds.push({ id: 'stg-det-well', kind: 'image', asset: 'ui-pill', x: cx, y: specY, w: innerW - 28, h: 28, alpha: 0.90 });
    text(
        cmds,
        'stg-det-spec',
        cx,
        specY,
        `单局 ${selectedDef.duration}s · 基础难度 ×${selectedDef.baseDifficulty.toFixed(2)} · 米饭 ×${selectedDef.riceMul.toFixed(2)} · 首通 +${selectedDef.firstClearVisa}核心`,
        13,
        COLORS.cyanBright,
    );
    text(
        cmds,
        'stg-det-rule',
        cx,
        detailY + 35,
        `全服固定同图 · 已通关 ${meta.highestClearedStage} 关 · 通关第 ${maxUnlocked} 关解锁第 ${maxUnlocked + 1} 关`,
        13,
        COLORS.muted,
    );

    // Affixes header & 2x2 grid
    const afxHdrY = my0 + 382;
    sectionDivider(cmds, 'stg-affix-hdr', cx, afxHdrY, innerW - 8, '危险词条 · 叠加增伤与米饭倍率', CYBER.gold, CYBER.cyanMid);

    const afxGap = 12;
    const afxW = Math.floor((innerW - afxGap) / 2);
    const afxH = 84;
    const afxStep = 96;
    const afx0Y = my0 + 448;

    for (let i = 0; i < HEAT_AFFIX_DEFS.length; i++) {
        const a = HEAT_AFFIX_DEFS[i];
        const col = i % 2;
        const row = Math.floor(i / 2);
        const x = col === 0 ? cx - afxW * 0.5 - afxGap * 0.5 : cx + afxW * 0.5 + afxGap * 0.5;
        const y = afx0Y + row * afxStep;
        const on = meta.activeAffixes.indexOf(a.id) >= 0;
        const hot = isHot(hover, x, y, afxW, afxH);

        framePlaque(
            cmds,
            `afx-${a.id}`,
            x,
            hot ? y - 1 : y,
            afxW,
            afxH,
            on ? COLORS.badFill : hot ? COLORS.btnHover : COLORS.btnFill,
            on ? COLORS.badBorder : hot ? COLORS.brightGold : COLORS.btnBorder,
            on ? COLORS.badHi : COLORS.btnHi,
            { raised: true, lip: on ? COLORS.badLip : COLORS.btnLip, lipHeight: 5 },
        );
        raritySlot(cmds, `afx-well-${a.id}`, x - afxW * 0.5 + 34, y, 40, 40, on ? COLORS.badBorder : COLORS.readoutBorder, COLORS.well);
        pushIcon(cmds, `afx-ico-${a.id}`, 'skull', x - afxW * 0.5 + 34, y, on ? COLORS.badBright : COLORS.dim, 2.2);
        shadowText(cmds, `afx-name-${a.id}`, x - 14, y - 14, a.name, 18, on ? COLORS.brightGold : COLORS.ink);
        text(cmds, `afx-pct-${a.id}`, x + afxW * 0.5 - 38, y - 14, `+${a.riceBonusPct}%`, 14, COLORS.goodBright);
        text(cmds, `afx-desc-${a.id}`, x + 22, y + 16, a.desc, 13, COLORS.muted);
        hits.push({ id: `toggle-affix-${a.id}`, x0: x - afxW * 0.5 - 2, x1: x + afxW * 0.5 + 2, y0: y - afxH * 0.5 - 2, y1: y + afxH * 0.5 + 2 });
    }

    // Bottom summary telemetry bar
    const dailySpec = getDailyChallengeSpec(meta);
    const footY = m.y1 - 44;
    framePlaque(cmds, 'stg-foot', cx, footY, innerW, 42, COLORS.readoutFill, COLORS.gold, COLORS.brightGold, { raised: false });
    shadowText(
        cmds,
        'stg-foot-txt',
        cx,
        footY,
        `难度 ×${overview.difficulty.toFixed(2)} · 米饭 ×${overview.riceMultiplier.toFixed(2)} · 今日复通核 ${dailySpec.repeatVisaEarned}/${dailySpec.repeatVisaCap}`,
        14,
        COLORS.brightGold,
    );
}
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
    cmds.push({ id: 'stg-rail-bg', kind: 'rect', x: 360, y: nodeY, w: 540, h: 8, fill: COLORS.well, radius: 4 });
    cmds.push({ id: 'stg-rail-core', kind: 'rect', x: 360, y: nodeY, w: 536, h: 2, fill: CYBER.cyan, alpha: 0.72, radius: 1 });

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
                ? COLORS.goodFill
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
    cmds.push({ id: 'stg-det-well', kind: 'image', asset: 'ui-pill', x: 360, y: specY, w: 608, h: 30, alpha: 0.90 });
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

