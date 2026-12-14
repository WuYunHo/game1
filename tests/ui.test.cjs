const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
    ZombieGateModel, ZG_RULES, WEAPONS, gateLabel, ENEMY_STATS,
    GATE_DEFS, WEAPON_CRATE_DEFS, resolveGateDef,
    composeZombieGate, laneToX, worldToScreenY, laneFromX, BOARD_COLS, BORDER_LEFT, BORDER_RIGHT,
    GATE_COLS_LEFT, GATE_COLS_RIGHT, TILE_W, FISH_DRAW_PX, ENEMY_DRAW_PX, TANK_DRAW_PX,
    play, enemy, gate,
} = require('./helpers.cjs');

test('board keeps side borders and maps the screen onto 3 lanes', () => {
    assert.equal(BOARD_COLS, 22);
    assert.equal(BORDER_LEFT, 0);
    assert.equal(BORDER_RIGHT, 21);
    assert.equal(laneFromX(0), 0);
    assert.equal(laneFromX(719), 2);
    assert.equal(laneFromX(360), 1);
    assert.ok(laneToX(0) > TILE_W);
    assert.ok(laneToX(2) < 700);
});

test('gates are one lane wide and a row always leaves one lane empty', () => {
    assert.equal(ZG_RULES.laneCount, 3);
    const m = play();
    const seen = new Set(m.gates.map(g => g.lane));
    assert.ok(seen.size >= 2);
    assert.ok([...seen].every(lane => lane >= 0 && lane <= 2));
});

test('units span about 1.5~2 floor tiles like Soul Knight', () => {
    assert.ok(Math.abs(TILE_W - 720 / 22) < 0.01);
    const fishTiles = FISH_DRAW_PX / TILE_W;
    const enemyTiles = ENEMY_DRAW_PX / TILE_W;
    const tankTiles = TANK_DRAW_PX / TILE_W;
    assert.ok(fishTiles >= 1.5 && fishTiles <= 2.0, `fish ${fishTiles.toFixed(2)} tiles`);
    assert.ok(enemyTiles >= 1.5 && enemyTiles <= 2.1, `enemy ${enemyTiles.toFixed(2)} tiles`);
    assert.ok(tankTiles >= 1.8 && tankTiles <= 2.3, `tank ${tankTiles.toFixed(2)} tiles`);
    assert.ok(FISH_DRAW_PX <= ENEMY_DRAW_PX);
    assert.ok(ENEMY_DRAW_PX < TANK_DRAW_PX);
});

test('presentation draws crates and keeps command ids unique', () => {
    const m = play();
    // Crates sit after LEVEL_LEAD_IN — stand near the first crate so it is on-screen.
    m.playerY = Math.max(0, m.weaponCrates[0].y - 4);
    const commands = composeZombieGate(m, { x: 360, y: 850 });
    assert.equal(new Set(commands.map(c => c.id)).size, commands.length);
    assert.ok(commands.some(c => String(c.id).startsWith('crate-')));
    assert.ok(commands.some(c => c.id === 'floor' && c.kind === 'graphicsBatch'));
    assert.ok((commands.find(c => c.id === 'floor').graphicsCommands || []).length >= 12);
    assert.ok(Number.isFinite(laneToX(2)));
    assert.ok(Number.isFinite(worldToScreenY(3, 1)));
});

test('floor rebuilds on row snap only and uses one rect per tile', () => {
    const m = play();
    m.phase = 'playing';
    // Keep both samples inside the same camera integer row.
    m.playerY = 9.4;
    const a = composeZombieGate(m, null).find(c => c.id === 'floor');
    m.playerY = 9.85;
    const b = composeZombieGate(m, null).find(c => c.id === 'floor');
    assert.equal(a.floorSnap, b.floorSnap, 'same integer camera row → same floor geometry');
    assert.equal(a.graphicsCommands.length, b.graphicsCommands.length);
    assert.ok(a.scrollY < b.scrollY, 'fractional scroll should increase');
    // ~1 rect/tile (no 4-layer bevels). Visible rows ≈ H/ROW_PX + pad, cols = 22.
    const maxTiles = Math.ceil(1280 / (720 / 22) + 6) * 22;
    assert.ok(a.graphicsCommands.length <= maxTiles, `too many floor cmds: ${a.graphicsCommands.length}`);
    assert.ok(a.graphicsCommands.length > BOARD_COLS * 10, 'expected a full visible floor');
    const snap0 = a.floorSnap;
    m.playerY = 9.4 + 1;
    const c = composeZombieGate(m, null).find(c => c.id === 'floor');
    assert.equal(c.floorSnap, snap0 + 1);
});


test('OutOfMatchIcons defines valid 12x12 pixel glyphs and outline shells', () => {
    const { OUT_MATCH_ICONS, OUT_ICON_GRID, outOfMatchIconPixels } = require('../assets/scripts/ui/out/OutOfMatchIcons.ts');
    const kinds = Object.keys(OUT_MATCH_ICONS);
    assert.ok(kinds.length >= 25);
    for (const kind of kinds) {
        const rows = OUT_MATCH_ICONS[kind];
        assert.equal(rows.length, OUT_ICON_GRID, `row count mismatch for ${kind}`);
        for (const r of rows) {
            assert.equal(r.length, OUT_ICON_GRID, `col width mismatch for ${kind}`);
        }
        const pixels = outOfMatchIconPixels(kind);
        assert.ok(pixels.some(p => p.body), `missing body pixels for ${kind}`);
        assert.ok(pixels.some(p => !p.body), `missing outline pixels for ${kind}`);
        for (const p of pixels) {
            assert.ok(p.col >= 0 && p.col < OUT_ICON_GRID && p.row >= 0 && p.row < OUT_ICON_GRID, `out-of-bounds pixel in ${kind}`);
        }
    }
});

test('OutOfMatchUi produces unique DrawCommand ids and non-overlapping hit targets across all modes and heights', () => {
    const { composeOutOfMatchUi, outOfMatchHitTargets } = require('../assets/scripts/ui/out/OutOfMatchUi.ts');
    const { createDefaultMetaSave, rollBlessingOffer } = require('../assets/scripts/meta/index.ts');
    const meta = createDefaultMetaSave();
    const maxedMeta = {
        ...meta,
        rice: 500,
        visaCores: 10,
        talents: { ...meta.talents, firepower: 5, squad_start: 4 },
        talentAwakenings: { ...meta.talentAwakenings, firepower: 1 },
        weaponLevels: { ...meta.weaponLevels, bushaoxin: 5 },
        weaponAwakenings: { ...meta.weaponAwakenings, bushaoxin: 1 },
        heroLevels: { ...meta.heroLevels, fish: 5 },
        heroAwakenings: { ...meta.heroAwakenings, fish: 1 },
    };
    const offer = rollBlessingOffer(meta);
    const pages = [
        { page: 'lobby' },
        { page: 'lobby', lobbyInfoOpen: true },
        { page: 'lobby', settingsOpen: true },
        { page: 'lobby', devDebugOpen: true },
        { page: 'lobby', meta: { ...meta, rice: 100 } },
        { page: 'lobby', meta: maxedMeta },
        { page: 'lobby', sidebarBonusAvailable: true },
        { page: 'lobby', lobbyInfoOpen: true, sidebarBonusAvailable: true },
        { page: 'heroes', heroTab: 'roster' },
        { page: 'heroes', heroTab: 'roster', meta: maxedMeta },
        { page: 'hero-detail' },
        { page: 'hero-detail', meta: maxedMeta },
        {
            page: 'hero-detail',
            meta: maxedMeta,
            upgradeFx: {
                kind: 'hero-awaken',
                targetId: 'fish',
                title: '✦ ★ 核心觉醒突破 ★ ✦',
                subtitle: '大肥鱼 觉0 → 觉1',
                statPopup: '永久获得：伤+18% 上限+6 增益门+1',
                accent: '#d996ff',
                elapsed: 0.25,
                duration: 2.3,
                burstId: 1,
            },
        },
        { page: 'heroes', heroTab: 'talents' },
        { page: 'heroes', heroTab: 'talents', meta: maxedMeta },
        { page: 'heroes', heroTab: 'armory' },
        { page: 'weapons' },
        { page: 'weapons', meta: maxedMeta },
        { page: 'weapons', previewWeaponId: 'dajieguo' },
        { page: 'weapon-detail' },
        { page: 'weapon-detail', meta: maxedMeta },
        { page: 'weapon-detail', previewWeaponId: 'dajieguo' },
        { page: 'weapon-detail', previewWeaponId: 'dajieguo', rewardedAdsEnabled: false },
        { page: 'weapon-detail', previewWeaponId: 'dajieguo', trialWeaponId: 'dajieguo' },
        {
            page: 'weapon-detail',
            meta: maxedMeta,
            upgradeFx: {
                kind: 'weapon-upgrade',
                targetId: 'bushaoxin',
                title: '▲ OVERCLOCK · 武器强化 ▲',
                subtitle: '不烧心 LV.1 → LV.2',
                statPopup: '武器伤害 +18% · 射速 +5%',
                accent: '#5ce1ff',
                elapsed: 0.22,
                duration: 1.68,
                burstId: 2,
            },
        },
        { page: 'blessing', blessingOffer: offer },
        { page: 'blessing', blessingOffer: offer, rewardedAdsEnabled: false },
        { page: 'talents' },
        { page: 'armory' },
        { page: 'stages', stagePage: 0 },
        { page: 'stages', stagePage: 1 },
        { page: 'stages', stagePage: 0, meta: { ...meta, highestClearedStage: 6, unlockedStages: [1, 2, 3, 4, 5, 6, 7], clearedStages: [1, 2, 3, 4, 5, 6], selectedStage: 1 } },
        { page: 'archive', archiveTab: 'ach' },
        { page: 'archive', archiveTab: 'bless' },
        { page: 'results', result: 'won', score: 250, kills: 15, peakUnits: 10, elapsed: 72 },
        {
            page: 'results',
            result: 'won',
            score: 250,
            kills: 15,
            peakUnits: 10,
            elapsed: 72,
            lastSettlement: {
                won: true, stage: 1, stageName: '第1关', blessingName: '三祝福全选',
                riceBase: 120, riceBonus: 30, riceEarned: 150, visaFromClear: 2,
                visaFromAffixAndBlessing: 0, visaFromCharge: 0, visaFromAchievements: 0,
                visaEarned: 2, riceFromAchievements: 0, chargeBefore: 0, chargeAfter: 0,
                chargeTriggered: false, newAchievements: [], unlockedNextStage: 2,
            },
        },
        {
            page: 'results',
            result: 'lost',
            score: 80,
            kills: 5,
            peakUnits: 4,
            elapsed: 24,
            meta: { ...meta, visaCharge: 2 },
            lastSettlement: {
                won: false, stage: 1, stageName: '第1关', blessingName: '无祝福',
                riceBase: 40, riceBonus: 10, riceEarned: 50, visaFromClear: 0,
                visaFromAffixAndBlessing: 0, visaFromCharge: 0, visaFromAchievements: 0,
                visaEarned: 0, riceFromAchievements: 0, chargeBefore: 1, chargeAfter: 2,
                chargeTriggered: false, newAchievements: [], unlockedNextStage: null,
            },
        },
        { page: 'results', result: 'won', score: 250, kills: 15, peakUnits: 10, elapsed: 72, resultAdClaimed: true },
        { page: 'results', result: 'won', score: 250, kills: 15, peakUnits: 10, elapsed: 72, rewardedAdsEnabled: false },
        { page: 'results', result: 'lost', score: 80, kills: 5, peakUnits: 4, elapsed: 24 },
        { page: 'settings' },
        { page: 'help' },
    ];
    for (const hasLive3dBackdrop of [false, true]) {
        for (const playH of [960, 1280, 1520]) {
            for (const p of pages) {
                const state = { meta, toast: '测试提示', hasLive3dBackdrop, clock: 1.5, ...p };
                const cmds = composeOutOfMatchUi(state, { x: 360, y: 540 }, playH);
                const ids = cmds.map(c => c.id);
                assert.equal(new Set(ids).size, ids.length, `duplicate ids on page ${p.page} h=${playH} 3d=${hasLive3dBackdrop}`);

                if (p.page === 'lobby' && hasLive3dBackdrop) {
                    const fullOpaqueBg = cmds.some(c =>
                        c.kind === 'rect'
                        && (c.w ?? 0) >= 700
                        && (c.h ?? 0) >= playH - 20
                        && (c.alpha == null || c.alpha >= 0.95),
                    );
                    assert.equal(fullOpaqueBg, false, 'live 3D lobby should keep center 3D viewport open');
                }

                const hits = outOfMatchHitTargets(state, playH);
                assert.ok(hits.length >= 2, `expected hit targets on page ${p.page}`);
                for (let i = 0; i < hits.length; i++) {
                    const a = hits[i];
                    assert.ok(a.x0 < a.x1 && a.y0 < a.y1, `invalid hit rect ${a.id} on ${p.page} h=${playH}`);
                    assert.ok(a.x0 >= 0 && a.x1 <= 720 && a.y0 >= 0 && a.y1 <= playH, `hit ${a.id} out of bounds on ${p.page} h=${playH}: ${JSON.stringify(a)}`);
                    for (let j = i + 1; j < hits.length; j++) {
                        const b = hits[j];
                        const overlap = a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
                        assert.equal(overlap, false, `hit overlap ${a.id} vs ${b.id} on ${p.page} h=${playH}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
                    }
                }
            }
        }
    }
});


test('skill button hit boxes stay in bounds and never overlap move pads across heights', () => {
    const { skillButtonHit } = require('../assets/scripts/ui/combat/ZombieGatePresentation.ts');
    const { movePadHit } = require('../assets/scripts/ui/combat/MovePadUi.ts');
    for (const playH of [960, 1280, 1520]) {
        const boxes = [
            skillButtonHit(0, playH),
            skillButtonHit(1, playH),
            skillButtonHit(2, playH),
            movePadHit('left', playH),
            movePadHit('right', playH),
        ];
        for (let i = 0; i < boxes.length; i++) {
            const a = boxes[i];
            assert.ok(a.x0 >= 0 && a.x1 <= 720 && a.y0 >= 0 && a.y1 <= playH);
            for (let j = i + 1; j < boxes.length; j++) {
                const b = boxes[j];
                const overlap = a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
                assert.equal(overlap, false, `overlap between box ${i} and ${j} at h=${playH}`);
            }
        }
    }
});


test('mascot heroes avoid brand names, enforce VISA unlock progression, support preview vs deploy, persist, and expose 3D viewport', () => {
    const {
        HERO_DEFS, createDefaultMetaSave, unlockMetaHero, selectMetaHero, computeMetaOverview,
        buildRunConfigFromMeta, settleMetaRun, sanitizeMetaSave,
    } = require('../assets/scripts/meta/index.ts');
    const { HERO_SKILL_DEFS } = require('../assets/scripts/core/ZombieGateConfig.ts');
    const { MetaProgressService, createMemoryStorageAdapter } = require('../assets/scripts/meta/MetaProgressService.ts');
    const { composeOutOfMatchUi, heroShowcaseViewport, outOfMatchHitTargets } = require('../assets/scripts/ui/out/OutOfMatchUi.ts');
    const { skillButtonHit } = require('../assets/scripts/ui/combat/ZombieGatePresentation.ts');

    assert.equal(HERO_DEFS.length, 5);
    assert.deepEqual(HERO_DEFS.map(h => h.id), ['fish', 'axe', 'dragon', 'book', 'cat']);
    // Ensure no explicit AI trademark names appear in hero or skill display strings
    const forbidden = /deepseek|chatgpt|claude|gemini|grok/i;
    for (const h of HERO_DEFS) {
        assert.equal(
            forbidden.test(`${h.name} ${h.codename} ${h.role} ${h.passiveTitle} ${h.passiveDesc} ${h.skillSummary} ${h.awakenShortTrait}`),
            false,
            `brand name leaked in ${h.id}`,
        );
    }
    for (const sk of Object.values(HERO_SKILL_DEFS)) {
        assert.equal(forbidden.test(`${sk.name} ${sk.shortDesc}`), false, `brand name leaked in skill ${sk.id}`);
    }

    // Skill bar right-alignment across 1 / 2 / 3 slots
    const hit1 = skillButtonHit(0, 1280, undefined, 1);
    const hit3Last = skillButtonHit(2, 1280, undefined, 3);
    assert.equal(hit1.cx, hit3Last.cx, '1-skill fish orb should align cleanly to rightmost skill slot');
    const hit2A = skillButtonHit(0, 1280, undefined, 2);
    const hit2B = skillButtonHit(1, 1280, undefined, 2);
    assert.equal(hit2B.cx, hit3Last.cx);
    assert.ok(hit2A.cx < hit2B.cx);

    const mem = createMemoryStorageAdapter();
    const svc = new MetaProgressService(mem);
    assert.equal(svc.getState().selectedHero, 'fish');
    assert.deepEqual(svc.getState().unlockedHeroes, ['fish']);

    // Locked hero cannot be selected until unlocked via VISA cores
    assert.equal(svc.selectHero('axe').ok, false);
    assert.equal(svc.unlockHero('axe').ok, false);
    svc.getState().visaCores = 12;
    const unlockAxe = svc.unlockHero('axe');
    assert.equal(unlockAxe.ok, true);
    assert.equal(svc.getState().selectedHero, 'axe');

    // Persistence, legacy migration & invalid hero fallback
    const svcReload = new MetaProgressService(mem);
    assert.equal(svcReload.getState().selectedHero, 'axe');
    assert.equal(svcReload.getState().unlockedHeroes.includes('axe'), true);
    assert.equal(sanitizeMetaSave({ selectedHero: 'gemini', unlockedHeroes: ['fish', 'cat'] }).selectedHero, 'cat');
    assert.equal(sanitizeMetaSave({ selectedHero: 'gemini' }).selectedHero, 'fish');
    assert.equal(sanitizeMetaSave({ selectedHero: 'unknown-bot' }).selectedHero, 'fish');

    // Distinct passives reflect in overview, run config, model, presentation, and settlement
    const axeOv = computeMetaOverview(svc.getState());
    assert.equal(axeOv.initialUnits, 2);
    assert.ok(axeOv.damageMul > 1.2);
    const axeCfg = buildRunConfigFromMeta(svc.getState(), null);
    assert.equal(axeCfg.heroId, 'axe');
    assert.equal(axeCfg.heroAsset, 'grok-axe');
    assert.equal(axeCfg.heroSkills.length, 2);
    const m = new ZombieGateModel();
    m.start(axeCfg.stage, { skipIntro: true, runMods: axeCfg.runMods });
    assert.equal(m.heroAsset, 'grok-axe');
    assert.equal(m.unitCount, 2);
    assert.equal(m.skillCount, 2);
    const combatCmds = composeZombieGate(m, null);
    assert.ok(combatCmds.some(c => c.id === 'unit-0' && c.asset === 'grok-axe'));
    assert.ok(combatCmds.some(c => c.id === 'hudSkillText0' && c.text === '裂地旋斧'));
    assert.ok(combatCmds.some(c => c.id === 'hudSkillText1' && c.text === '战神霸体'));
    assert.equal(combatCmds.some(c => c.id === 'hudSkillText2'), false, '2-skill hero must not render a 3rd skill orb');

    // Dragon adds max units; Book adds range & rice yield; Cat speeds up fire rate (after VISA unlock)
    const rich = { ...createDefaultMetaSave(), visaCores: 50 };
    const dragonSave = unlockMetaHero(rich, 'dragon').save;
    assert.equal(computeMetaOverview(dragonSave).maxUnits, 52);

    const bookSave = unlockMetaHero(rich, 'book').save;
    assert.ok(computeMetaOverview(bookSave).fireRange > 6.3);
    const baseSettle = settleMetaRun(createDefaultMetaSave(), {
        won: true, stage: 1, score: 200, kills: 20, peakUnits: 10, elapsed: 72, affixes: [], blessingId: null,
    });
    const bookSettle = settleMetaRun(bookSave, {
        won: true, stage: 1, score: 200, kills: 20, peakUnits: 10, elapsed: 72, affixes: [], blessingId: null,
    });
    assert.ok(bookSettle.settlement.riceEarned > baseSettle.settlement.riceEarned);

    const catSave = unlockMetaHero(rich, 'cat').save;
    assert.ok(computeMetaOverview(catSave).intervalMul < 0.9);

    // Hero Main Screen UI exposes 2 sub-tabs, 5 preview cards, deploy/unlock & detail entry button, and non-overlapping 3D viewport
    const hits = outOfMatchHitTargets({ page: 'heroes', heroTab: 'roster', previewHeroId: 'dragon', meta: svc.getState() }, 1280);
    const hitIds = new Set(hits.map(h => h.id));
    for (const id of ['lobby', 'heroes', 'weapons', 'hero-tab-roster', 'hero-tab-talents', 'deploy-hero', 'open-hero-detail']) {
        assert.ok(hitIds.has(id), `missing hit target ${id}`);
    }
    assert.equal(hitIds.has('hero-upgrade'), false, 'hero upgrade should live inside Hero Detail Page');
    assert.equal(hitIds.has('stages'), false, 'stages is now a Lobby home icon, not a global bottom tab');
    assert.equal(hitIds.has('archive'), false, 'archive is now a Lobby home icon, not a global bottom tab');
    assert.equal(hitIds.has('talents'), false, 'talents should live inside Hero Main Screen, not bottom nav');
    assert.equal(hitIds.has('hero-tab-armory'), false, 'weapons now lives in top-level bottom nav');
    for (const h of HERO_DEFS) {
        assert.ok(hitIds.has(`preview-hero-${h.id}`), `missing hero preview hit preview-hero-${h.id}`);
    }
    const vp = heroShowcaseViewport(1280);
    assert.ok(vp.w >= 600 && vp.h >= 300, 'upper hero 3D showcase should be full-width lobby-style');
    assert.equal(vp.x, 360, 'upper hero 3D showcase should be horizontally centered');
    for (const h of hits) {
        const overlapVp = h.x0 < vp.x1 && h.x1 > vp.x0 && h.y0 < vp.y1 && h.y1 > vp.y0;
        assert.equal(overlapVp, false, `hit ${h.id} should not overlap 3D drag viewport`);
    }
    // Second row cards (book, cat) must be left-aligned with first row columns 0 and 1 (fish, axe)
    const byId = new Map(hits.map(h => [h.id, h]));
    assert.equal(byId.get('preview-hero-book').x0, byId.get('preview-hero-fish').x0, 'row 2 col 0 should left-align with row 1 col 0');
    assert.equal(byId.get('preview-hero-cat').x0, byId.get('preview-hero-axe').x0, 'row 2 col 1 should left-align with row 1 col 1');
    const heroCmds = composeOutOfMatchUi({ page: 'heroes', heroTab: 'roster', previewHeroId: 'dragon', meta: svc.getState() }, null, 1280);
    assert.ok(heroCmds.some(c => c.id === 'hero-name' && String(c.text).includes('银鳞龙')));
    assert.ok(heroCmds.some(c => c.id === 'btn-deploy-hero-txt' && String(c.text).includes('解锁 6核心')));
    const unlockedHeroCmds = composeOutOfMatchUi({ page: 'heroes', heroTab: 'roster', previewHeroId: 'fish', meta: svc.getState() }, null, 1280);
    assert.ok(unlockedHeroCmds.some(c => c.id === 'btn-deploy-hero-txt' && String(c.text).includes('设为上阵')));
});

test('dual-board leaderboard sorts descending, paginates, formats metrics, and renders self summary', () => {
    const {
        buildFallbackClearedBoard,
        buildFallbackDailyBoard,
        formatClearedStagesLabel,
        formatDailyScoreLabel,
        formatSelfHint,
        paginateLeaderboard,
    } = require('../assets/scripts/ui/combat/LeaderboardUi.ts');
    const { composeLeaderboardOverlay } = require('../assets/scripts/ui/combat/ZombieGatePresentation.ts');

    // 1. Cleared stages board (multi-page + sorted descending)
    const stageRows = buildFallbackClearedBoard(7);
    assert.ok(stageRows.length >= 6, `expected multi-page fallback board, got ${stageRows.length}`);
    for (let i = 1; i < stageRows.length; i++) {
        assert.ok((stageRows[i - 1].clearedStages ?? stageRows[i - 1].score) >= (stageRows[i].clearedStages ?? stageRows[i].score));
    }
    assert.equal(formatClearedStagesLabel({ name: '我', score: 7, clearedStages: 7, self: true }), '7 关');

    const page0 = paginateLeaderboard(stageRows, 'stages', 0, 5);
    const page1 = paginateLeaderboard(stageRows, 'stages', 1, 5);
    assert.equal(page0.rows.length, 5);
    assert.equal(page0.totalPages, 2);
    assert.equal(page1.startRank, 6);
    assert.ok(page0.selfSummary.rank !== null && page0.selfSummary.rank >= 1);
    assert.ok(formatSelfHint(page0.selfSummary, 'stages').length > 0);

    const stageCmds = composeLeaderboardOverlay(stageRows, null, 1280, { tab: 'stages', page: 0 });
    assert.ok(stageCmds.some(c => c.id === 'lbTitle' && c.text === '好友通关榜'));
    assert.ok(stageCmds.some(c => c.id === 'lbSub' && c.text === '微信好友 · 最高通关数'));
    assert.ok(stageCmds.some(c => c.id === 'lbScore0' && typeof c.text === 'string' && c.text.endsWith(' 关')));
    assert.ok(stageCmds.some(c => c.id === 'lbSelfRank'));
    assert.ok(stageCmds.some(c => c.id === 'lbPageText' && c.text === '1 / 2 页'));

    // 2. Daily score board
    const dailyRows = buildFallbackDailyBoard(2150);
    assert.equal(formatDailyScoreLabel({ name: '我', score: 2150, dailyScore: 2150, self: true }), '2,150 分');
    for (let i = 1; i < dailyRows.length; i++) {
        assert.ok((dailyRows[i - 1].dailyScore ?? dailyRows[i - 1].score) >= (dailyRows[i].dailyScore ?? dailyRows[i].score));
    }
    const dailyCmds = composeLeaderboardOverlay(dailyRows, null, 1280, { tab: 'daily', page: 0, dateKey: '20261206' });
    assert.ok(dailyCmds.some(c => c.id === 'lbTitle' && c.text === '每日积分榜'));
    assert.ok(dailyCmds.some(c => c.id === 'lbSub' && c.text === '微信好友 · 今日积分 (12-06)'));
    assert.ok(dailyCmds.some(c => c.id === 'lbScore0' && typeof c.text === 'string' && c.text.endsWith(' 分')));

    // 3. WeChat sub-context mode leaves inner viewport clear for SubContextView
    const wxCmds = composeLeaderboardOverlay(stageRows, null, 1280, { tab: 'stages', page: 0, useSubContext: true });
    assert.ok(wxCmds.some(c => c.id === 'lbViewport'));
    assert.equal(wxCmds.some(c => c.id === 'lbRow0-body'), false);
    assert.ok(wxCmds.some(c => c.id === 'lbClose-body') && wxCmds.some(c => c.id === 'lbCloseText'));

    // 4. All DrawCommand IDs are unique
    const ids = stageCmds.map(c => c.id);
    assert.equal(new Set(ids).size, ids.length, 'leaderboard DrawCommand ids should be unique');
});

test('lobby page defaults to minimalist CTA + foldable bar and expands pre-battle info on demand', () => {
    const { composeOutOfMatchUi, outOfMatchHitTargets } = require('../assets/scripts/ui/out/OutOfMatchUi.ts');
    const { createDefaultMetaSave } = require('../assets/scripts/meta/index.ts');
    const meta = createDefaultMetaSave();

    const collapsedHits = outOfMatchHitTargets({ page: 'lobby', meta }, 1280);
    const collapsedIds = collapsedHits.map(h => h.id);
    // TopBar (stages, archive, leaderboard, settings), 3-tab bottomNav (lobby, heroes, weapons), daily challenge pill, foldable bar, and Start CTA
    assert.deepEqual(
        collapsedIds.slice().sort(),
        ['archive', 'heroes', 'leaderboard', 'lobby', 'settings', 'stages', 'start-daily-challenge', 'start-flow', 'toggle-lobby-info', 'weapons'],
    );
    const lbHit = collapsedHits.find(h => h.id === 'leaderboard');
    const stgHit = collapsedHits.find(h => h.id === 'stages');
    const arcHit = collapsedHits.find(h => h.id === 'archive');
    assert.equal(stgHit.y0, lbHit.y0, 'stages icon should share top-row tier with leaderboard on Lobby');
    assert.equal(arcHit.y0, lbHit.y0, 'archive icon should share top-row tier with leaderboard on Lobby');

    const collapsedCmds = composeOutOfMatchUi({ page: 'lobby', meta, hasLive3dBackdrop: true }, null, 1280);
    const collapsedRail = collapsedCmds.find(c => c.id === 'live3d-deck-rail');
    assert.ok(collapsedRail && collapsedRail.y > 920, `expected deep open 3D stage on collapsed lobby, got rail y=${collapsedRail?.y}`);
    assert.equal(collapsedCmds.some(c => c.id === 'lobby-charge-txt'), false);

    const expandedHits = outOfMatchHitTargets({ page: 'lobby', lobbyInfoOpen: true, meta }, 1280);
    const expandedIds = new Set(expandedHits.map(h => h.id));
    assert.equal(expandedIds.has('toggle-lobby-info'), true);
    assert.equal(expandedIds.has('quick-upgrade'), true);
    assert.equal(expandedIds.has('help'), true);
    assert.equal(expandedIds.has('start-flow'), true);

    // Start CTA stays anchored at the exact same position whether folded or expanded
    const ctaCollapsed = collapsedHits.find(h => h.id === 'start-flow');
    const ctaExpanded = expandedHits.find(h => h.id === 'start-flow');
    assert.deepEqual(ctaExpanded, ctaCollapsed);

    const expandedCmds = composeOutOfMatchUi({ page: 'lobby', lobbyInfoOpen: true, meta, hasLive3dBackdrop: true }, null, 1280);
    assert.equal(expandedCmds.some(c => c.id === 'lobby-charge-txt'), true);
    assert.equal(expandedCmds.some(c => c.id === 'lobby-goal-txt'), true);
});

test('meme weapons main screen, 2D pixel PNG assets, 3D turntable viewport, and in-match crate tier progression', () => {
    const fs = require('node:fs');
    const path = require('node:path');
    const {
        ARMORY_DEFS, createDefaultMetaSave, unlockMetaWeapon, upgradeMetaWeapon,
        computeMetaOverview, buildRunConfigFromMeta,
    } = require('../assets/scripts/meta/index.ts');
    const { composeOutOfMatchUi, weaponShowcaseViewport, outOfMatchHitTargets } = require('../assets/scripts/ui/out/OutOfMatchUi.ts');

    assert.equal(ARMORY_DEFS.length, 5);
    assert.deepEqual(ARMORY_DEFS.map(w => w.id), ['bushaoxin', 'shaoxin', 'hangbao', 'hongwen', 'dajieguo']);
    assert.deepEqual(ARMORY_DEFS.map(w => w.name), ['不烧心', '烧心', '夯爆', '红温', '大结果']);

    // Verify all 5 2D pixel art PNGs (256x256) and Cocos .meta files exist
    const artDir = path.resolve(__dirname, '../assets/resources/art');
    for (const w of ARMORY_DEFS) {
        const pngPath = path.join(artDir, `${w.asset}.png`);
        const metaPath = path.join(artDir, `${w.asset}.png.meta`);
        assert.equal(fs.existsSync(pngPath), true, `missing weapon PNG ${w.asset}.png`);
        assert.equal(fs.existsSync(metaPath), true, `missing weapon meta ${w.asset}.png.meta`);
        const buf = fs.readFileSync(pngPath);
        assert.equal(buf[0], 0x89);
        assert.equal(buf.readUInt32BE(16), 256, `${w.asset}.png width should be 256`);
        assert.equal(buf.readUInt32BE(20), 256, `${w.asset}.png height should be 256`);
    }

    // Weapon Main Screen UI exposes 3D turntable viewport, 5 weapon cards, unlock/equip & upgrade buttons
    let save = createDefaultMetaSave();
    save.visaCores = 20;
    save.rice = 600;
    const hits = outOfMatchHitTargets({ page: 'weapons', previewWeaponId: 'hangbao', meta: save }, 1280);
    const hitIds = new Set(hits.map(h => h.id));
    for (const id of ['lobby', 'heroes', 'weapons', 'weapon-primary', 'open-weapon-detail']) {
        assert.ok(hitIds.has(id), `missing hit target ${id} on weapons page`);
    }
    assert.equal(hitIds.has('weapon-upgrade'), false, 'weapon upgrade should live inside Weapon Detail Page');
    assert.equal(hitIds.has('stages'), false, 'stages should not clutter bottom nav on weapons page');
    assert.equal(hitIds.has('archive'), false, 'archive should not clutter bottom nav on weapons page');
    for (const w of ARMORY_DEFS) {
        assert.ok(hitIds.has(`preview-weapon-${w.id}`), `missing weapon preview hit preview-weapon-${w.id}`);
    }
    const vp = weaponShowcaseViewport(1280);
    assert.ok(vp.w >= 600 && vp.h >= 300, 'upper weapon 3D showcase should be full-width');
    assert.equal(vp.x, 360, 'upper weapon 3D showcase should be horizontally centered');
    for (const h of hits) {
        const overlapVp = h.x0 < vp.x1 && h.x1 > vp.x0 && h.y0 < vp.y1 && h.y1 > vp.y0;
        assert.equal(overlapVp, false, `hit ${h.id} should not overlap weapon 3D drag viewport`);
    }
    const byId = new Map(hits.map(h => [h.id, h]));
    assert.equal(byId.get('preview-weapon-hongwen').x0, byId.get('preview-weapon-bushaoxin').x0, 'row 2 col 0 aligns with row 1 col 0');
    assert.equal(byId.get('preview-weapon-dajieguo').x0, byId.get('preview-weapon-shaoxin').x0, 'row 2 col 1 aligns with row 1 col 1');

    // Unlock & upgrade 夯爆 -> exposes weapon-upgrade hit target and boosts firepower
    const baseOv = computeMetaOverview(save);
    save = unlockMetaWeapon(save, 'hangbao').save;
    save = upgradeMetaWeapon(save, 'hangbao').save;
    const hangbaoOv = computeMetaOverview(save);
    assert.ok(hangbaoOv.damageMul > baseOv.damageMul * 1.35, '夯爆 should deal heavy damage');

    const unlockedDetailHits = outOfMatchHitTargets({ page: 'weapon-detail', previewWeaponId: 'hangbao', meta: save }, 1280);
    assert.ok(unlockedDetailHits.some(h => h.id === 'weapon-upgrade'), 'unlocked weapon should expose rice upgrade button on weapon-detail page');
    const wpCmds = composeOutOfMatchUi({ page: 'weapons', previewWeaponId: 'hangbao', meta: save }, null, 1280);
    assert.ok(wpCmds.some(c => c.id === 'wp-name' && String(c.text).includes('夯爆')));

    // In-match held weapon sprite, weapon color, and crate tier evolution (夯爆 -> 夯爆·2阶 -> 夯爆·3阶)
    const cfg = buildRunConfigFromMeta(save, null);
    assert.equal(cfg.weaponId, 'hangbao');
    assert.equal(cfg.weaponAsset, 'weapon-hangbao');
    const m = new ZombieGateModel();
    m.start(cfg.stage, { skipIntro: true, runMods: cfg.runMods });
    assert.equal(m.weaponId, 'hangbao');
    assert.equal(m.weapon.name, '夯爆');
    assert.equal(m.weaponColor, '#ffd24c');
    const combatCmds = composeZombieGate(m, null);
    assert.ok(combatCmds.some(c => c.id === 'unit-weapon-0' && c.asset === 'weapon-hangbao'));

    // Smashing a tier-1 crate then tier-2 crate evolves in-run stage while keeping 夯爆 archetype
    m.enemies = [];
    m.gates = [];
    m.weaponCrates = [{ id: 901, lane: m.playerCol, y: m.playerY + 2, hp: 1, maxHp: 20, tier: 1, hitFlash: 0, claimed: false }];
    m.fireCooldown = 0;
    m.tick(0.02);
    assert.equal(m.weaponTier, 1);
    assert.equal(m.weaponId, 'hangbao');
    assert.equal(m.weapon.name, '夯爆·2阶');

    m.weaponCrates = [{ id: 902, lane: m.playerCol, y: m.playerY + 2, hp: 1, maxHp: 30, tier: 2, hitFlash: 0, claimed: false }];
    m.fireCooldown = 0;
    m.tick(0.02);
    assert.equal(m.weaponTier, 2);
    assert.equal(m.weaponId, 'hangbao');
    assert.equal(m.weapon.name, '夯爆·3阶');
});

test('OutOfMatchController and UI expose awakening buttons and execute awakenings across talents, weapons, and heroes', () => {
    const { MetaProgressService, createMemoryStorageAdapter } = require('../assets/scripts/meta/MetaProgressService.ts');
    const { OutOfMatchController } = require('../assets/scripts/ui/out/OutOfMatchController.ts');
    const { outOfMatchHitTargets } = require('../assets/scripts/ui/out/OutOfMatchUi.ts');

    const svc = new MetaProgressService(createMemoryStorageAdapter());
    const ctrl = new OutOfMatchController(svc);
    svc.getState().rice = 5000;
    svc.getState().visaCores = 30;

    // 1. Hero detail modal: upgrade LV.1 -> LV.5 then awaken via controller
    ctrl.handleAction('heroes');
    ctrl.handleAction('open-hero-detail');
    assert.equal(ctrl.page, 'heroes');
    assert.equal(ctrl.heroDetailOpen, true);
    const feedbackLog = [];
    const hooks = { onFeedback: (ev) => feedbackLog.push(ev) };
    for (let i = 1; i < 5; i++) ctrl.handleAction('hero-upgrade', hooks);
    assert.equal(svc.getState().heroLevels.fish, 5);
    assert.equal(ctrl.upgradeFx.kind, 'hero-upgrade');
    assert.equal(ctrl.upgradeFx.isMaxLevel, true);
    const heroMaxHits = outOfMatchHitTargets({ page: 'heroes', heroDetailOpen: true, previewHeroId: 'fish', meta: svc.getState() }, 1280);
    assert.ok(heroMaxHits.some(h => h.id === 'hero-awaken'));
    ctrl.handleAction('hero-awaken', hooks);
    assert.equal(svc.getState().heroAwakenings.fish, 1);
    assert.equal(svc.getState().heroLevels.fish, 1);
    assert.equal(ctrl.upgradeFx.kind, 'hero-awaken');

    // 2. Talent upgrade 0 -> 5 then awaken via controller
    ctrl.handleAction('hero-tab-talents');
    for (let i = 0; i < 5; i++) ctrl.handleAction('upgrade-talent-firepower', hooks);
    assert.equal(svc.getState().talents.firepower, 5);
    const talMaxHits = outOfMatchHitTargets({ page: 'heroes', heroTab: 'talents', meta: svc.getState() }, 1280);
    assert.ok(talMaxHits.some(h => h.id === 'awaken-talent-firepower'));
    ctrl.handleAction('awaken-talent-firepower', hooks);
    assert.equal(svc.getState().talentAwakenings.firepower, 1);
    assert.equal(svc.getState().talents.firepower, 0);

    // 3. Weapon detail modal: upgrade LV.1 -> LV.5 then awaken via controller
    ctrl.handleAction('weapons');
    ctrl.handleAction('open-weapon-detail');
    assert.equal(ctrl.page, 'weapons');
    assert.equal(ctrl.weaponDetailOpen, true);
    for (let i = 1; i < 5; i++) ctrl.handleAction('weapon-upgrade', hooks);
    assert.equal(svc.getState().weaponLevels.bushaoxin, 5);
    assert.equal(ctrl.upgradeFx.kind, 'weapon-upgrade');
    const wpMaxHits = outOfMatchHitTargets({ page: 'weapons', weaponDetailOpen: true, previewWeaponId: 'bushaoxin', meta: svc.getState() }, 1280);
    assert.ok(wpMaxHits.some(h => h.id === 'weapon-awaken'));
    ctrl.handleAction('weapon-awaken', hooks);
    assert.equal(svc.getState().weaponAwakenings.bushaoxin, 1);
    assert.equal(svc.getState().weaponLevels.bushaoxin, 1);
    assert.equal(ctrl.upgradeFx.kind, 'weapon-awaken');
    assert.ok(feedbackLog.some(e => e.type === 'hero-upgrade'));
    assert.ok(feedbackLog.some(e => e.type === 'hero-awaken'));
    assert.ok(feedbackLog.some(e => e.type === 'weapon-upgrade'));
    assert.ok(feedbackLog.some(e => e.type === 'weapon-awaken'));
    assert.ok(feedbackLog.some(e => e.type === 'talent-awaken'));
});

test('mobile safe area adapts in-game and out-of-match buttons across notch, capsule, and home-indicator profiles', () => {
    const {
        computeMobileSafeAreaInsets, getSafeAreaInsets, setSafeAreaInsets, ZERO_SAFE_AREA,
    } = require('../assets/scripts/ui/SafeArea.ts');
    const {
        controlIconHit, pauseIconHit, controlCloseHit,
    } = require('../assets/scripts/ui/combat/CombatHudUi.ts');
    const {
        leaderboardButtonHit, leaderboardCloseHit, leaderboardTabHit,
        leaderboardPagerHit, leaderboardViewportRect,
    } = require('../assets/scripts/ui/combat/LeaderboardUi.ts');
    const { movePadHit } = require('../assets/scripts/ui/combat/MovePadUi.ts');
    const { skillButtonHit, combatHudFrameSignature, setPlayHeight } = require('../assets/scripts/ui/combat/ZombieGatePresentation.ts');
    const { composeOutOfMatchUi, outOfMatchHitTargets } = require('../assets/scripts/ui/out/OutOfMatchUi.ts');
    const { createDefaultMetaSave, rollBlessingOffer } = require('../assets/scripts/meta/index.ts');

    // 1. iPhone 14 Pro in WeChat Mini Game (393x852 logical -> 720x1561 design, Dynamic Island + capsule + home bar)
    const wxPro = computeMobileSafeAreaInsets({
        playW: 720,
        playH: 1561,
        wxWindowInfo: {
            screenWidth: 393,
            screenHeight: 852,
            statusBarHeight: 59,
            safeArea: { top: 59, bottom: 818, left: 0, right: 393, width: 393, height: 759 },
        },
        wxMenuButton: { top: 54, bottom: 86, left: 299, right: 386, width: 87, height: 32 },
    });
    assert.ok(wxPro.top >= 165, `expected top inset to clear WeChat capsule, got ${wxPro.top}`);
    assert.ok(wxPro.bottom >= 60, `expected bottom inset to clear home indicator, got ${wxPro.bottom}`);
    assert.equal(wxPro.left, 0);
    assert.equal(wxPro.right, 0);

    // 2. Cocos sys.getSafeAreaRect(false) conversion (bottom-left Y-up -> top-left Y-down)
    const cocosInsets = computeMobileSafeAreaInsets({
        playW: 720,
        playH: 1560,
        visibleSize: { width: 720, height: 1560 },
        cocosSafeRect: { x: 16, y: 64, width: 688, height: 1388 },
    });
    assert.deepEqual(cocosInsets, { top: 108, bottom: 64, left: 16, right: 16 });

    // 2b. Android WeChat punch-hole device: authoritative wx safeArea must not inherit symmetric bottom inset from Cocos
    const wxAndroidSymmetricGuard = computeMobileSafeAreaInsets({
        playW: 720,
        playH: 1560,
        visibleSize: { width: 720, height: 1560 },
        cocosSafeRect: { x: 0, y: 92, width: 720, height: 1376 },
        wxWindowInfo: {
            screenWidth: 360,
            screenHeight: 780,
            windowWidth: 360,
            windowHeight: 780,
            statusBarHeight: 46,
            safeArea: { top: 46, bottom: 780, left: 0, right: 360, width: 360, height: 734 },
        },
        wxMenuButton: { top: 50, bottom: 82, left: 266, right: 353, width: 87, height: 32 },
    });
    assert.equal(wxAndroidSymmetricGuard.bottom, 0, `expected Android bottom inset 0, got ${wxAndroidSymmetricGuard.bottom}`);
    assert.ok(wxAndroidSymmetricGuard.top >= 170, `expected Android top inset to clear WeChat capsule, got ${wxAndroidSymmetricGuard.top}`);

    // 2c. Android WeChat with virtual nav bar (screenHeight > windowHeight): must compute bottom relative to windowHeight
    const wxAndroidNavBar = computeMobileSafeAreaInsets({
        playW: 720,
        playH: 1504,
        wxWindowInfo: {
            screenWidth: 360,
            screenHeight: 800,
            windowWidth: 360,
            windowHeight: 752,
            statusBarHeight: 36,
            safeArea: { top: 36, bottom: 752, left: 0, right: 360, width: 360, height: 716 },
        },
        wxMenuButton: { top: 40, bottom: 72, left: 266, right: 353, width: 87, height: 32 },
    });
    assert.equal(wxAndroidNavBar.bottom, 0, `expected no phantom bottom inset when canvas ends at windowHeight, got ${wxAndroidNavBar.bottom}`);

    // 2d. iPhone 14 Pro with symmetric Cocos rect: must keep true 34pt home-indicator bottom (~62), not mirrored 59pt top (~108)
    const wxProSymmetricGuard = computeMobileSafeAreaInsets({
        playW: 720,
        playH: 1561,
        visibleSize: { width: 720, height: 1561 },
        cocosSafeRect: { x: 0, y: 108, width: 720, height: 1345 },
        wxWindowInfo: {
            screenWidth: 393,
            screenHeight: 852,
            windowWidth: 393,
            windowHeight: 852,
            statusBarHeight: 59,
            safeArea: { top: 59, bottom: 818, left: 0, right: 393, width: 393, height: 759 },
        },
        wxMenuButton: { top: 54, bottom: 86, left: 299, right: 386, width: 87, height: 32 },
    });
    assert.equal(wxProSymmetricGuard.bottom, 62, `expected true 34pt home indicator inset (62), got ${wxProSymmetricGuard.bottom}`);

    // 3. In-game buttons stay strictly inside safe area and never overlap
    const profiles = [
        { name: 'iphone14pro-wx', playH: 1561, safe: wxPro },
        { name: 'iphoneSE-wx', playH: 1280, safe: { top: 118, bottom: 0, left: 0, right: 0 } },
        { name: 'short-notched', playH: 1040, safe: { top: 96, bottom: 56, left: 12, right: 12 } },
    ];
    try {
        const m = play();
        for (const p of profiles) {
            setPlayHeight(p.playH);
            const applied = setSafeAreaInsets(p.safe, p.playH);
            const sig = combatHudFrameSignature(m, { left: false, right: false }, { controlMode: 'buttons', controlPopupOpen: false, paused: false }, p.playH);
            assert.ok(sig.includes(`|${applied.top}|${applied.bottom}|`), `HUD signature should include safe area for ${p.name}`);

            const combatButtons = [
                { id: 'pause', ...pauseIconHit() },
                { id: 'control', ...controlIconHit() },
                { id: 'lb', ...leaderboardButtonHit() },
                { id: 'moveL', ...movePadHit('left', p.playH) },
                { id: 'moveR', ...movePadHit('right', p.playH) },
                { id: 'skill0', ...skillButtonHit(0, p.playH) },
                { id: 'skill1', ...skillButtonHit(1, p.playH) },
                { id: 'skill2', ...skillButtonHit(2, p.playH) },
            ];
            for (const b of combatButtons) {
                assert.ok(
                    b.y0 >= applied.top && b.y1 <= p.playH - applied.bottom
                    && b.x0 >= applied.left && b.x1 <= 720 - applied.right,
                    `in-game button ${b.id} violated safe area on ${p.name}: ${JSON.stringify(b)} vs ${JSON.stringify(applied)}`,
                );
            }
            for (let i = 0; i < combatButtons.length; i++) {
                for (let j = i + 1; j < combatButtons.length; j++) {
                    const a = combatButtons[i];
                    const b = combatButtons[j];
                    const overlap = a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
                    assert.equal(overlap, false, `in-game overlap ${a.id} vs ${b.id} on ${p.name}`);
                }
            }
            const ctrlClose = controlCloseHit(p.playH);
            const lbControls = [
                { id: 'lbTabStages', ...leaderboardTabHit('stages', p.playH) },
                { id: 'lbTabDaily', ...leaderboardTabHit('daily', p.playH) },
                { id: 'lbViewport', ...leaderboardViewportRect(p.playH) },
                { id: 'lbPrev', ...leaderboardPagerHit('prev', p.playH) },
                { id: 'lbNext', ...leaderboardPagerHit('next', p.playH) },
                { id: 'lbClose', ...leaderboardCloseHit(p.playH) },
            ];
            assert.ok(ctrlClose.y1 <= p.playH - applied.bottom && ctrlClose.y0 >= applied.top);
            for (const c of lbControls) {
                assert.ok(
                    c.y1 <= p.playH - applied.bottom && c.y0 >= applied.top
                    && c.x0 >= applied.left && c.x1 <= 720 - applied.right,
                    `leaderboard control ${c.id} violated safe area on ${p.name}: ${JSON.stringify(c)}`,
                );
            }
            for (let i = 0; i < lbControls.length; i++) {
                for (let j = i + 1; j < lbControls.length; j++) {
                    const a = lbControls[i];
                    const b = lbControls[j];
                    const overlap = a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
                    assert.equal(overlap, false, `leaderboard overlap ${a.id} vs ${b.id} on ${p.name}`);
                }
            }
        }

        // 4. Out-of-match buttons across all pages stay inside safe area and never overlap
        const meta = createDefaultMetaSave();
        const offer = rollBlessingOffer(meta);
        const pages = [
            { page: 'lobby' },
            { page: 'lobby', lobbyInfoOpen: true },
            { page: 'lobby', settingsOpen: true },
            { page: 'lobby', devDebugOpen: true },
            { page: 'lobby', stagesOpen: true, stagePage: 0 },
            { page: 'lobby', archiveOpen: true, archiveTab: 'ach', archivePage: 0 },
            { page: 'lobby', archiveOpen: true, archiveTab: 'bless', archivePage: 0 },
            { page: 'heroes', heroTab: 'roster' },
            { page: 'hero-detail' },
            { page: 'heroes', heroTab: 'talents' },
            { page: 'weapons' },
            { page: 'weapon-detail' },
            { page: 'weapon-detail', previewWeaponId: 'dajieguo', rewardedAdsEnabled: false },
            { page: 'blessing', blessingOffer: offer },
            { page: 'blessing', blessingOffer: offer, rewardedAdsEnabled: false },
            { page: 'stages', stagePage: 0 },
            { page: 'archive', archiveTab: 'ach' },
            { page: 'archive', archiveTab: 'bless' },
            { page: 'results', result: 'won', score: 250, kills: 15, peakUnits: 10, elapsed: 72 },
            { page: 'results', result: 'won', score: 250, kills: 15, peakUnits: 10, elapsed: 72, rewardedAdsEnabled: false },
            { page: 'settings' },
            { page: 'help' },
        ];
        for (const p of profiles) {
            const applied = setSafeAreaInsets(p.safe, p.playH);
            for (const pg of pages) {
                const state = { meta, hasLive3dBackdrop: true, clock: 1.0, ...pg };
                const cmds = composeOutOfMatchUi(state, null, p.playH);
                assert.equal(new Set(cmds.map(c => c.id)).size, cmds.length, `duplicate ids on ${pg.page} (${p.name})`);
                const hits = outOfMatchHitTargets(state, p.playH);
                for (let i = 0; i < hits.length; i++) {
                    const a = hits[i];
                    assert.ok(
                        a.y0 >= applied.top && a.y1 <= p.playH - applied.bottom
                        && a.x0 >= applied.left && a.x1 <= 720 - applied.right,
                        `out-of-match button ${a.id} violated safe area on ${pg.page} (${p.name}): ${JSON.stringify(a)} vs ${JSON.stringify(applied)}`,
                    );
                    for (let j = i + 1; j < hits.length; j++) {
                        const b = hits[j];
                        const overlap = a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
                        assert.equal(overlap, false, `out-of-match overlap ${a.id} vs ${b.id} on ${pg.page} (${p.name})`);
                    }
                }
            }
        }
    } finally {
        setSafeAreaInsets(ZERO_SAFE_AREA);
        setPlayHeight(1280);
    }
    assert.deepEqual(getSafeAreaInsets(), ZERO_SAFE_AREA);
});

test('lobby settings modal cycles 1 / 1/2 / 1/4 pixel quality and toggles gesture/buttons control mode with new defaults', () => {
    const {
        DEFAULT_CONTROL_MODE, DEFAULT_PIXEL_QUALITY, nextPixelQuality, normalizePixelQuality,
    } = require('../assets/scripts/ui/combat/CombatHudUi.ts');
    const { MetaProgressService, createMemoryStorageAdapter } = require('../assets/scripts/meta/MetaProgressService.ts');
    const { OutOfMatchController } = require('../assets/scripts/ui/out/OutOfMatchController.ts');
    const { composeOutOfMatchUi, outOfMatchHitTargets } = require('../assets/scripts/ui/out/OutOfMatchUi.ts');

    assert.equal(DEFAULT_CONTROL_MODE, 'gesture');
    assert.equal(DEFAULT_PIXEL_QUALITY, '1');
    assert.equal(normalizePixelQuality('invalid'), '1');
    assert.equal(normalizePixelQuality('1/2'), '1/2');
    assert.equal(normalizePixelQuality('1/4'), '1/4');

    const svc = new MetaProgressService(createMemoryStorageAdapter());
    const ctrl = new OutOfMatchController(svc);
    const model = new ZombieGateModel();
    let controlMode = DEFAULT_CONTROL_MODE;
    let pixelQuality = DEFAULT_PIXEL_QUALITY;

    const hooks = {
        onToggleControlMode: () => {
            controlMode = controlMode === 'buttons' ? 'gesture' : 'buttons';
            return controlMode;
        },
        onCyclePixelQuality: () => {
            pixelQuality = nextPixelQuality(pixelQuality);
            return pixelQuality;
        },
    };

    // Clicking settings from lobby opens the floating modal without leaving lobby
    ctrl.handleAction('settings', hooks);
    assert.equal(ctrl.page, 'lobby');
    assert.equal(ctrl.settingsOpen, true);

    const modalState = ctrl.toViewState(model, { controlMode, pixelQuality });
    const modalHits = outOfMatchHitTargets(modalState, 1280).map(h => h.id).sort();
    assert.deepEqual(modalHits, [
        'setting-0', 'setting-dev-debug', 'setting-quality', 'setting-reset', 'setting-tutorial', 'settings-close',
        'settings-close-mask-b', 'settings-close-mask-l', 'settings-close-mask-r', 'settings-close-mask-t',
    ]);

    const initialCmds = composeOutOfMatchUi(modalState, null, 1280);
    assert.ok(initialCmds.some(c => c.id === 'set-modal-val-0' && String(c.text).includes('1 分辨率')));
    assert.ok(initialCmds.some(c => c.id === 'set-modal-val-1' && String(c.text).includes('手势操作')));

    // Cycle pixel quality: 1 -> 1/2 -> 1/4 -> 1
    ctrl.handleAction('setting-quality', hooks);
    assert.equal(pixelQuality, '1/2');
    const halfCmds = composeOutOfMatchUi(ctrl.toViewState(model, { controlMode, pixelQuality }), null, 1280);
    assert.ok(halfCmds.some(c => c.id === 'set-modal-val-0' && String(c.text).includes('1/2 分辨率')));

    ctrl.handleAction('setting-quality', hooks);
    assert.equal(pixelQuality, '1/4');
    const quarterCmds = composeOutOfMatchUi(ctrl.toViewState(model, { controlMode, pixelQuality }), null, 1280);
    assert.ok(quarterCmds.some(c => c.id === 'set-modal-val-0' && String(c.text).includes('1/4 分辨率')));

    ctrl.handleAction('setting-quality', hooks);
    assert.equal(pixelQuality, '1');

    // Toggle control mode: gesture -> buttons -> gesture
    ctrl.handleAction('setting-0', hooks);
    assert.equal(controlMode, 'buttons');
    const btnCmds = composeOutOfMatchUi(ctrl.toViewState(model, { controlMode, pixelQuality }), null, 1280);
    assert.ok(btnCmds.some(c => c.id === 'set-modal-val-1' && String(c.text).includes('按键操作')));

    ctrl.handleAction('setting-0', hooks);
    assert.equal(controlMode, 'gesture');

    // Close modal returns to lobby interaction
    ctrl.handleAction('settings-close', hooks);
    assert.equal(ctrl.settingsOpen, false);
    assert.equal(ctrl.page, 'lobby');
});

test('hero roster shows only the 5 hero cards without legacy model toggle button', () => {
    const { MetaProgressService, createMemoryStorageAdapter } = require('../assets/scripts/meta/MetaProgressService.ts');
    const { OutOfMatchController } = require('../assets/scripts/ui/out/OutOfMatchController.ts');
    const { composeOutOfMatchUi, outOfMatchHitTargets } = require('../assets/scripts/ui/out/OutOfMatchUi.ts');
    const { DEFAULT_CONTROL_MODE, DEFAULT_PIXEL_QUALITY } = require('../assets/scripts/ui/combat/CombatHudUi.ts');

    const svc = new MetaProgressService(createMemoryStorageAdapter());
    const ctrl = new OutOfMatchController(svc);
    const model = new ZombieGateModel();

    ctrl.handleAction('heroes');
    const state = ctrl.toViewState(model, {
        controlMode: DEFAULT_CONTROL_MODE,
        pixelQuality: DEFAULT_PIXEL_QUALITY,
    });
    const hits = outOfMatchHitTargets(state, 1280);
    assert.equal(hits.some(h => h.id === 'toggle-hero-model'), false, 'hero roster must not include legacy toggle-hero-model button');
    assert.equal(hits.filter(h => h.id.startsWith('preview-hero-')).length, 5, 'hero roster should expose all 5 hero cards');
    const cmds = composeOutOfMatchUi(state, null, 1280);
    assert.equal(cmds.some(c => c.id.startsWith('hero-model-test-')), false, 'hero roster must not render legacy model toggle card');
});

test('hero and weapon detail pages host detailed stats, upgrade/awaken VFX, and layered AudioFeedback fanfares', () => {
    const { MetaProgressService, createMemoryStorageAdapter } = require('../assets/scripts/meta/MetaProgressService.ts');
    const { OutOfMatchController } = require('../assets/scripts/ui/out/OutOfMatchController.ts');
    const { composeOutOfMatchUi, detailShowcaseViewport, outOfMatchHitTargets } = require('../assets/scripts/ui/out/OutOfMatchUi.ts');
    const { AudioFeedback } = require('../assets/scripts/platform/AudioFeedback.ts');
    const { DEFAULT_CONTROL_MODE, DEFAULT_PIXEL_QUALITY } = require('../assets/scripts/ui/combat/CombatHudUi.ts');

    const svc = new MetaProgressService(createMemoryStorageAdapter());
    svc.getState().rice = 2000;
    svc.getState().visaCores = 20;
    const ctrl = new OutOfMatchController(svc);
    const model = new ZombieGateModel();

    // 1. Navigate Heroes -> open Hero Detail large modal -> switch hero -> upgrade -> verify VFX & detailShowcaseViewport
    ctrl.handleAction('heroes');
    ctrl.handleAction('open-hero-detail');
    assert.equal(ctrl.page, 'heroes');
    assert.equal(ctrl.heroDetailOpen, true);
    assert.equal(ctrl.isTurntablePage(), true);
    assert.equal(ctrl.previewHeroId, 'fish');

    ctrl.handleAction('detail-next-hero');
    assert.equal(ctrl.previewHeroId, 'axe');
    // Locked hero detail modal shows unlock button + 2 bespoke skill cards + hero-unlock celebration VFX
    const lockedCmds = composeOutOfMatchUi(ctrl.toViewState(model, { controlMode: DEFAULT_CONTROL_MODE, pixelQuality: DEFAULT_PIXEL_QUALITY }), null, 1280);
    assert.ok(lockedCmds.some(c => c.id === 'hdet-skill-name-0' && String(c.text).includes('裂地旋斧')));
    assert.ok(lockedCmds.some(c => c.id === 'hdet-skill-name-1' && String(c.text).includes('战神霸体')));
    assert.equal(lockedCmds.some(c => c.id === 'hdet-skill-name-2'), false);
    const unlockEvents = [];
    ctrl.handleAction('deploy-hero', { onFeedback: (e) => unlockEvents.push(e) });
    assert.equal(unlockEvents.length, 1);
    assert.equal(unlockEvents[0].type, 'hero-unlock');
    assert.ok(ctrl.upgradeFx && ctrl.upgradeFx.kind === 'hero-unlock');
    ctrl.handleAction('detail-prev-hero');
    assert.equal(ctrl.previewHeroId, 'fish');

    const hHits = outOfMatchHitTargets(ctrl.toViewState(model, { controlMode: DEFAULT_CONTROL_MODE, pixelQuality: DEFAULT_PIXEL_QUALITY }), 1280);
    const hHitIds = new Set(hHits.map(h => h.id));
    for (const id of ['detail-back', 'detail-prev-hero', 'detail-next-hero', 'deploy-hero', 'hero-upgrade']) {
        assert.ok(hHitIds.has(id), `missing ${id} on hero detail modal`);
    }
    const hClose = hHits.find(h => h.id === 'detail-back');
    assert.ok(hClose && hClose.x0 > 550 && hClose.y0 < 350, `hero detail close should be in upper-right corner, got ${JSON.stringify(hClose)}`);
    assert.ok(hHits.some(h => h.id.startsWith('detail-back-mask-')), 'hero detail modal must expose clickable backdrop mask');
    const vp = detailShowcaseViewport(1280);
    assert.ok(vp.w >= 240 && vp.h >= 280, `detail showcase viewport too small: ${JSON.stringify(vp)}`);
    assert.ok(vp.x < 360, `detail showcase should sit on the left side: ${JSON.stringify(vp)}`);
    for (const h of hHits) {
        const overlapVp = h.x0 < vp.x1 && h.x1 > vp.x0 && h.y0 < vp.y1 && h.y1 > vp.y0;
        assert.equal(overlapVp, false, `hit ${h.id} overlaps detailShowcaseViewport`);
    }
    const hDetCmds = composeOutOfMatchUi(ctrl.toViewState(model, { controlMode: DEFAULT_CONTROL_MODE, pixelQuality: DEFAULT_PIXEL_QUALITY }), null, 1280);
    const hNameCmd = hDetCmds.find(c => c.id === 'hdet-name');
    assert.ok(hNameCmd && hNameCmd.x > vp.x1, `hero info should sit to the right of left showcase: ${JSON.stringify(hNameCmd)} vs ${JSON.stringify(vp)}`);

    const events = [];
    ctrl.handleAction('hero-upgrade', { onFeedback: (e) => events.push(e) });
    assert.equal(events.length, 1);
    assert.equal(events[0].type, 'hero-upgrade');
    assert.ok(ctrl.upgradeFx && ctrl.upgradeFx.kind === 'hero-upgrade');

    const yawBefore = ctrl.previewYaw;
    const dirty = ctrl.tick(0.18, false, false);
    assert.equal(dirty, true, 'active upgradeFx should mark frame dirty');
    assert.notEqual(ctrl.previewYaw, yawBefore, 'upgrade celebration should boost preview spin');

    const fxCmds = composeOutOfMatchUi(ctrl.toViewState(model, { controlMode: DEFAULT_CONTROL_MODE }), null, 1280);
    for (const id of ['upfx-beam-outer', 'upfx-ray-0', 'upfx-ring-0', 'upfx-particles', 'upfx-title', 'upfx-pop', 'hdet-stat-dmg-val', 'hdet-pass-desc']) {
        assert.ok(fxCmds.some(c => c.id === id), `expected DrawCommand ${id} during hero upgrade celebration`);
    }

    // Expire upgradeFx cleanly
    ctrl.tick(2.5, false, false);
    assert.equal(ctrl.upgradeFx, null);

    // Mask click closes hero detail modal back to heroes roster
    ctrl.handleAction('detail-back-mask-t');
    assert.equal(ctrl.heroDetailOpen, false);
    assert.equal(ctrl.page, 'heroes');

    // Clicking any hero card (even a different non-previewed hero) opens its detail modal directly
    ctrl.handleAction('preview-hero-dragon');
    assert.equal(ctrl.previewHeroId, 'dragon');
    assert.equal(ctrl.heroDetailOpen, true);
    ctrl.handleAction('detail-back');
    assert.equal(ctrl.heroDetailOpen, false);
    ctrl.handleAction('preview-hero-fish');
    assert.equal(ctrl.previewHeroId, 'fish');
    assert.equal(ctrl.heroDetailOpen, true);
    ctrl.handleAction('detail-back');
    assert.equal(ctrl.heroDetailOpen, false);

    // 2. Navigate Weapons -> clicking any weapon card directly opens Weapon Detail large modal -> unlock & upgrade -> verify VFX & detail commands
    ctrl.handleAction('weapons');
    ctrl.handleAction('preview-weapon-hangbao');
    assert.equal(ctrl.page, 'weapons');
    assert.equal(ctrl.weaponDetailOpen, true);
    assert.equal(ctrl.previewWeaponId, 'hangbao');
    ctrl.handleAction('detail-back');
    assert.equal(ctrl.weaponDetailOpen, false);
    // open-weapon-detail button still works as direct shortcut for current previewed weapon
    ctrl.handleAction('open-weapon-detail');
    assert.equal(ctrl.page, 'weapons');
    assert.equal(ctrl.weaponDetailOpen, true);
    assert.equal(ctrl.previewWeaponId, 'hangbao');
    ctrl.handleAction('weapon-primary', { onFeedback: (e) => events.push(e) });
    assert.equal(events[events.length - 1].type, 'weapon-unlock');
    assert.equal(ctrl.upgradeFx.kind, 'weapon-unlock');
    ctrl.handleAction('weapon-upgrade', { onFeedback: (e) => events.push(e) });
    assert.equal(events[events.length - 1].type, 'weapon-upgrade');
    assert.equal(ctrl.upgradeFx.kind, 'weapon-upgrade');

    ctrl.tick(0.20, false, false);
    const wFxCmds = composeOutOfMatchUi(ctrl.toViewState(model, { controlMode: DEFAULT_CONTROL_MODE }), null, 1280);
    for (const id of ['upfx-beam-outer', 'upfx-particles', 'upfx-title', 'wdet-stat-dmg-val', 'wdet-pass-desc']) {
        assert.ok(wFxCmds.some(c => c.id === id), `expected DrawCommand ${id} during weapon upgrade celebration`);
    }

    ctrl.handleAction('detail-back');
    assert.equal(ctrl.weaponDetailOpen, false);
    assert.equal(ctrl.page, 'weapons');

    // 3. Verify AudioFeedback upgrade/awaken/unlock/error SFX schedule rich layered WebAudio nodes
    const origAudioCtx = globalThis.AudioContext;
    let oscCount = 0;
    let noiseCount = 0;
    let filterSweepCount = 0;
    try {
        globalThis.AudioContext = class FakeAudioContext {
            constructor() {
                this.currentTime = 1.0;
                this.sampleRate = 44100;
                this.destination = {};
            }
            createOscillator() {
                oscCount++;
                return {
                    type: 'sine',
                    frequency: {
                        value: 440,
                        setValueAtTime() {},
                        exponentialRampToValueAtTime() {},
                    },
                    connect() {},
                    start() {},
                    stop() {},
                };
            }
            createGain() {
                return {
                    gain: {
                        value: 1,
                        setValueAtTime() {},
                        linearRampToValueAtTime() {},
                        exponentialRampToValueAtTime() {},
                    },
                    connect() {},
                };
            }
            createBuffer(_ch, len) {
                return { getChannelData: () => new Float32Array(len) };
            }
            createBufferSource() {
                noiseCount++;
                return { buffer: null, connect() {}, start() {}, stop() {} };
            }
            createBiquadFilter() {
                return {
                    type: 'lowpass',
                    frequency: {
                        value: 1000,
                        setValueAtTime() {},
                        exponentialRampToValueAtTime() { filterSweepCount++; },
                    },
                    connect() {},
                };
            }
        };
        const af = new AudioFeedback();
        af.playHeroUpgrade(3, false);
        const afterHeroOsc = oscCount;
        assert.ok(afterHeroOsc >= 15, `expected layered hero upgrade fanfare oscillators, got ${afterHeroOsc}`);
        af.playWeaponUpgrade(5, true);
        assert.ok(oscCount - afterHeroOsc >= 15, 'expected layered weapon upgrade forge SFX');
        const beforeAwaken = oscCount;
        af.playAwakenFanfare('hero', 1);
        assert.ok(oscCount - beforeAwaken >= 20, 'expected grand layered awakening fanfare');
        af.playWeaponUnlock();
        af.playUiError();
        assert.ok(noiseCount >= 4, 'expected filtered noise whoosh/forge bursts');
        assert.ok(filterSweepCount >= 4, 'expected frequency-swept filter bursts');
    } finally {
        if (origAudioCtx === undefined) delete globalThis.AudioContext;
        else globalThis.AudioContext = origAudioCtx;
    }
});

test('stages and achievements open as large modals with top-right close, mask-click dismiss, single-column list, and claimable stage rewards', () => {
    const { MetaProgressService, createMemoryStorageAdapter } = require('../assets/scripts/meta/MetaProgressService.ts');
    const { ACHIEVEMENT_MILESTONES } = require('../assets/scripts/meta/index.ts');
    const { OutOfMatchController } = require('../assets/scripts/ui/out/OutOfMatchController.ts');
    const { composeOutOfMatchUi, outOfMatchHitTargets } = require('../assets/scripts/ui/out/OutOfMatchUi.ts');
    const { leaderboardCloseHit, leaderboardPanelRect } = require('../assets/scripts/ui/combat/LeaderboardUi.ts');
    const { controlCloseHit, controlPopupRect } = require('../assets/scripts/ui/combat/CombatHudUi.ts');

    const svc = new MetaProgressService(createMemoryStorageAdapter());
    const ctrl = new OutOfMatchController(svc);

    // 1. Stages opens as a modal over Lobby, with top-right close & mask-click close
    ctrl.handleAction('stages');
    assert.equal(ctrl.page, 'lobby');
    assert.equal(ctrl.stagesOpen, true);
    const stgHits = outOfMatchHitTargets({ page: 'lobby', stagesOpen: true, meta: svc.getState() }, 1280);
    const stgClose = stgHits.find(h => h.id === 'stages-close');
    assert.ok(stgClose, 'stages modal must expose top-right close button');
    assert.ok(stgClose.x0 > 550 && stgClose.y0 < 400, `stages close should be in upper-right corner, got ${JSON.stringify(stgClose)}`);
    assert.ok(stgHits.some(h => h.id.startsWith('stages-close-mask-')), 'stages modal must expose clickable backdrop mask');
    ctrl.handleAction('stages-close-mask-t');
    assert.equal(ctrl.stagesOpen, false);

    // 2. Achievements opens as a large modal with single-column paginated list and claimable stage rewards
    svc.getState().achievements = ['first_run', 'first_win'];
    ctrl.handleAction('archive');
    assert.equal(ctrl.page, 'lobby');
    assert.equal(ctrl.archiveOpen, true);
    const arcCmds = composeOutOfMatchUi({ page: 'lobby', archiveOpen: true, archiveTab: 'ach', archivePage: 0, meta: svc.getState() }, null, 1280);
    assert.ok(arcCmds.some(c => c.id === 'arc-ms-title' && String(c.text).includes('阶段性奖励')));
    const rowCenters = ['first_run', 'first_win', 'kills_50', 'kills_250']
        .map(id => arcCmds.find(c => c.id === `arc-ach-${id}-body`))
        .filter(Boolean);
    assert.equal(rowCenters.length, 4, 'single-column archive page 0 should show 4 achievement rows');
    assert.ok(rowCenters.every(c => c.x === 360), 'single-column archive rows should be horizontally centered');

    const arcHits = outOfMatchHitTargets({ page: 'lobby', archiveOpen: true, archiveTab: 'ach', archivePage: 0, meta: svc.getState() }, 1280);
    const arcClose = arcHits.find(h => h.id === 'archive-close');
    assert.ok(arcClose && arcClose.x0 > 550 && arcClose.y0 < 350, `archive close should be in upper-right corner, got ${JSON.stringify(arcClose)}`);
    assert.ok(arcHits.some(h => h.id.startsWith('archive-close-mask-')), 'archive modal must expose clickable backdrop mask');

    // Claiming 2-achievement milestone grants Rice + VISA cores once
    const riceBefore = svc.getState().rice;
    const visaBefore = svc.getState().visaCores;
    ctrl.handleAction('claim-milestone-2');
    assert.equal(svc.getState().rice, riceBefore + ACHIEVEMENT_MILESTONES[0].rewardRice);
    assert.equal(svc.getState().visaCores, visaBefore + ACHIEVEMENT_MILESTONES[0].rewardVisa);
    assert.deepEqual(svc.getState().claimedAchievementMilestones, [2]);
    // Second claim is rejected
    ctrl.handleAction('claim-milestone-2');
    assert.equal(svc.getState().rice, riceBefore + ACHIEVEMENT_MILESTONES[0].rewardRice);

    // Mask click closes archive modal
    ctrl.handleAction('archive-close-mask-b');
    assert.equal(ctrl.archiveOpen, false);

    // 3. Settings, Leaderboard, and Control modals all place close button in upper-right of modal panel
    const setHits = outOfMatchHitTargets({ page: 'lobby', settingsOpen: true, meta: svc.getState() }, 1280);
    const setClose = setHits.find(h => h.id === 'settings-close');
    assert.ok(setClose && setClose.x0 > 550 && setClose.y0 < 500, `settings close should be upper-right, got ${JSON.stringify(setClose)}`);
    assert.ok(setHits.some(h => h.id.startsWith('settings-close-mask-')), 'settings modal must expose clickable mask');

    const lbPanel = leaderboardPanelRect(1280);
    const lbClose = leaderboardCloseHit(1280);
    assert.ok(lbClose.cx > lbPanel.cx && lbClose.cy < lbPanel.cy, 'leaderboard close must be in upper-right quadrant');

    const ctrlPanel = controlPopupRect(1280);
    const ctrlClose = controlCloseHit(1280);
    assert.ok(ctrlClose.cx > ctrlPanel.cx && ctrlClose.cy < ctrlPanel.cy, 'control popup close must be in upper-right quadrant');
});

test('settings developer debug panel grants 99999 rice, 99 cores, and refreshes account straight into newbie tutorial', () => {
    const {
        DEV_DEBUG_RICE_GRANT, DEV_DEBUG_VISA_GRANT, TUTORIAL_REWARD_RICE, shouldAutoLaunchTutorial,
    } = require('../assets/scripts/meta/index.ts');
    const { MetaProgressService, createMemoryStorageAdapter } = require('../assets/scripts/meta/MetaProgressService.ts');
    const { OutOfMatchController } = require('../assets/scripts/ui/out/OutOfMatchController.ts');
    const { composeOutOfMatchUi, outOfMatchHitTargets } = require('../assets/scripts/ui/out/OutOfMatchUi.ts');
    const { DEFAULT_CONTROL_MODE, DEFAULT_PIXEL_QUALITY } = require('../assets/scripts/ui/combat/CombatHudUi.ts');

    const mem = createMemoryStorageAdapter();
    const svc = new MetaProgressService(mem);
    const ctrl = new OutOfMatchController(svc);
    const model = new ZombieGateModel();

    // 1. Open Settings -> click Developer Debug button -> opens Dev Debug panel
    ctrl.handleAction('settings');
    assert.equal(ctrl.settingsOpen, true);
    assert.equal(ctrl.devDebugOpen, false);

    ctrl.handleAction('setting-dev-debug');
    assert.equal(ctrl.settingsOpen, false);
    assert.equal(ctrl.devDebugOpen, true);

    const debugState = ctrl.toViewState(model, { controlMode: DEFAULT_CONTROL_MODE, pixelQuality: DEFAULT_PIXEL_QUALITY });
    const debugHits = outOfMatchHitTargets(debugState, 1280);
    const debugHitIds = debugHits.map(h => h.id).sort();
    assert.deepEqual(debugHitIds, [
        'dev-add-rice',
        'dev-add-visa',
        'dev-debug-back',
        'dev-debug-close',
        'dev-debug-close-mask-b',
        'dev-debug-close-mask-l',
        'dev-debug-close-mask-r',
        'dev-debug-close-mask-t',
        'dev-reset-tutorial',
    ]);
    const debugClose = debugHits.find(h => h.id === 'dev-debug-close');
    assert.ok(debugClose && debugClose.x0 > 550 && debugClose.y0 < 500, 'dev debug close button should be in upper-right');

    const debugCmds = composeOutOfMatchUi(debugState, null, 1280);
    assert.ok(debugCmds.some(c => c.id === 'dev-modal-title' && String(c.text).includes('开发者调试')));
    assert.ok(debugCmds.some(c => c.id === 'dev-modal-lbl-0' && String(c.text).includes('99999')));
    assert.ok(debugCmds.some(c => c.id === 'dev-modal-lbl-1' && String(c.text).includes('99')));
    assert.ok(debugCmds.some(c => c.id === 'dev-modal-lbl-2' && String(c.text).includes('刷新账号')));

    // 2. Grant 99999 rice & 99 cores and verify persistence
    ctrl.handleAction('dev-add-rice');
    assert.equal(svc.getState().rice, DEV_DEBUG_RICE_GRANT);
    ctrl.handleAction('dev-add-visa');
    assert.equal(svc.getState().visaCores, DEV_DEBUG_VISA_GRANT);

    const reloaded = new MetaProgressService(mem);
    assert.equal(reloaded.getState().rice, 99999);
    assert.equal(reloaded.getState().visaCores, 99);

    // Spend some resources & mark tutorial completed so account is progressed
    svc.completeTutorial({ skipped: false, grantReward: true });
    svc.upgradeTalent('squad_start');
    svc.unlockWeapon('hangbao');
    assert.equal(shouldAutoLaunchTutorial(svc.getState()), false);
    assert.equal(svc.getState().talents.squad_start, 1);

    // 3. Back to settings button returns to settings modal, and standalone settingsPage also exposes setting-dev-debug
    ctrl.handleAction('dev-debug-back');
    assert.equal(ctrl.devDebugOpen, false);
    assert.equal(ctrl.settingsOpen, true);
    const settingsPageHits = outOfMatchHitTargets({ page: 'settings', meta: svc.getState() }, 1280);
    assert.ok(settingsPageHits.some(h => h.id === 'setting-dev-debug'));

    // Re-open debug panel and click "Refresh Account (experience newbie tutorial)"
    ctrl.handleAction('setting-dev-debug');
    assert.equal(ctrl.devDebugOpen, true);

    let resetAccountCalled = false;
    let tutorialStartedReplay = null;
    const handled = ctrl.handleAction('dev-reset-tutorial', {
        onResetAccount: () => { resetAccountCalled = true; },
        onStartTutorial: (isReplay) => {
            tutorialStartedReplay = isReplay;
            ctrl.startTutorialRun(model);
        },
    });
    assert.equal(handled, true);
    assert.equal(resetAccountCalled, true);
    assert.equal(tutorialStartedReplay, false);
    assert.equal(ctrl.devDebugOpen, false);
    assert.equal(ctrl.settingsOpen, false);
    assert.equal(model.tutorialMode, true);
    assert.equal(model.stage, 0);

    // Account state is completely fresh and persisted
    const freshSave = new MetaProgressService(mem).getState();
    assert.equal(freshSave.rice, 0);
    assert.equal(freshSave.visaCores, 0);
    assert.equal(freshSave.talents.squad_start, 0);
    assert.deepEqual(freshSave.unlockedWeapons, ['bushaoxin']);
    assert.equal(shouldAutoLaunchTutorial(freshSave), true);

    // Completing the freshly launched tutorial grants first-time 60 rice reward and triggers meta guide
    model.phase = 'won';
    model.kills = 10;
    model.peakUnits = 8;
    model.elapsed = 20;
    const tutRes = ctrl.recordRunResult(model);
    assert.equal(tutRes.isTutorial, true);
    assert.equal(tutRes.tutorialRewardRice, TUTORIAL_REWARD_RICE);
    assert.equal(ctrl.tutorialResult?.isFirstCompletion, true);
});

test('UiTheme and UiPixelArt atlas provide valid 9-slice sprites, 12 skill icons, system icons, and circular HUD cooldown arcs', () => {
    const { UI_THEME } = require('../assets/scripts/ui/UiTheme.ts');
    const { getUiPixelAtlas, getUiSkillAssetKey, getUiIconAssetKey } = require('../assets/scripts/ui/UiPixelArt.ts');
    const { HERO_SKILL_DEFS } = require('../assets/scripts/core/ZombieGateConfig.ts');
    const { OUT_MATCH_ICONS } = require('../assets/scripts/ui/out/OutOfMatchIcons.ts');
    const { COMBAT_HUD_ICONS } = require('../assets/scripts/ui/combat/CombatHudIcons.ts');

    // 1. Unified My Heroes Twilight Dungeon palette tokens are valid 6-digit hex strings
    for (const [key, val] of Object.entries(UI_THEME)) {
        assert.match(val, /^#[0-9a-f]{6}$/i, `UI_THEME.${key} must be valid hex color, got ${val}`);
    }

    // 2. Every sprite in getUiPixelAtlas() has valid RGBA8888 pixel data, non-empty alpha, and valid 9-slice insets
    const atlas = getUiPixelAtlas();
    const keys = Object.keys(atlas);
    assert.ok(keys.length >= 65, `expected rich procedural UI atlas (>=65 sprites), got ${keys.length}`);
    for (const key of keys) {
        const entry = atlas[key];
        const { width, height, data } = entry.bitmap;
        assert.ok(width >= 16 && height >= 16, `sprite ${key} dimensions too small: ${width}x${height}`);
        assert.equal(data.length, width * height * 4, `sprite ${key} RGBA byte length mismatch`);
        let opaquePixels = 0;
        for (let i = 3; i < data.length; i += 4) {
            if (data[i] > 0) opaquePixels++;
        }
        assert.ok(opaquePixels > 0, `sprite ${key} must contain visible pixels`);
        if (entry.slice9) {
            const [top, right, bottom, left] = entry.slice9;
            assert.ok(top > 0 && right > 0 && bottom > 0 && left > 0, `sprite ${key} slice9 insets must be positive`);
            assert.ok(left + right < width && top + bottom < height, `sprite ${key} slice9 exceeds bitmap size`);
        }
    }

    // 3. All 12 hero skills have bespoke pixel icon bitmaps
    const skillIds = Object.keys(HERO_SKILL_DEFS);
    assert.equal(skillIds.length, 12);
    for (const sid of skillIds) {
        const assetKey = getUiSkillAssetKey(sid);
        assert.equal(assetKey, `ui-skill-${sid}`, `missing dedicated skill icon for ${sid}`);
        assert.ok(atlas[assetKey], `atlas missing ${assetKey}`);
    }

    // 4. All out-of-match and combat HUD icons have multi-color shaded pixel bitmaps
    for (const kind of Object.keys(OUT_MATCH_ICONS)) {
        const assetKey = getUiIconAssetKey(kind);
        assert.equal(assetKey, `ui-ico-${kind}`, `missing shaded pixel icon for out-of-match kind ${kind}`);
        assert.ok(atlas[assetKey], `atlas missing ${assetKey}`);
    }
    for (const kind of Object.keys(COMBAT_HUD_ICONS)) {
        const assetKey = getUiIconAssetKey(kind);
        assert.equal(assetKey, `ui-ico-${kind}`, `missing shaded pixel icon for combat HUD kind ${kind}`);
        assert.ok(atlas[assetKey], `atlas missing ${assetKey}`);
    }

    // 5. Combat HUD renders circular skill orbs, bespoke icons, circular pie/ring cooldown arcs, and outlined HUD text
    const { createDefaultMetaSave, unlockMetaHero, buildRunConfigFromMeta } = require('../assets/scripts/meta/index.ts');
    const catSave = unlockMetaHero({ ...createDefaultMetaSave(), visaCores: 50 }, 'cat').save;
    const catCfg = buildRunConfigFromMeta(catSave, null);
    const model = new ZombieGateModel();
    model.start(catCfg.stage, { skipIntro: true, runMods: catCfg.runMods });
    model.skillStates[0].cooldown = 8;
    model.skillStates[0].maxCooldown = 22;
    const cmds = composeZombieGate(model);
    assert.ok(cmds.some(c => c.id === 'hudSkillOrb0' && c.kind === 'image' && c.asset === 'ui-orb-dim'), 'cooling skill must use dim circular orb');
    assert.ok(cmds.some(c => c.id === 'hudSkillIcon0' && c.kind === 'image' && c.asset === 'ui-skill-cat_prism'), 'skill orb must render bespoke skill icon');
    assert.ok(cmds.some(c => c.id === 'hudSkillPie0' && c.kind === 'arc' && c.pie === true), 'cooling skill must draw circular pie sweep');
    assert.ok(cmds.some(c => c.id === 'hudSkillArc0' && c.kind === 'arc' && c.pie === false), 'cooling skill must draw circular progress ring');
    assert.ok(cmds.some(c => c.id === 'hudUnitsText' && c.outline === UI_THEME.inkBlack), 'floating HUD counters must use native full outline');
});





