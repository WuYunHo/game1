const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
    ZombieGateModel, ZG_RULES, WEAPONS, gateLabel, ENEMY_STATS,
    GATE_DEFS, WEAPON_CRATE_DEFS, resolveGateDef,
    composeZombieGate, laneToX, worldToScreenY, laneFromX, BOARD_COLS, BORDER_LEFT, BORDER_RIGHT,
    GATE_COLS_LEFT, GATE_COLS_RIGHT, TILE_W, FISH_DRAW_PX, ENEMY_DRAW_PX, TANK_DRAW_PX,
    play, enemy, gate,
} = require('./helpers.cjs');

test('meta dual-currency settlement awards rice on defeat and VISA cores on clear/charge/achievements', () => {
    const {
        createDefaultMetaSave, settleMetaRun, VISA_CHARGE_MAX,
    } = require('../assets/scripts/meta/index.ts');
    let save = createDefaultMetaSave();

    // 3 qualified defeats (elapsed >= 12s) trigger pity charge +1 VISA core
    for (let i = 0; i < VISA_CHARGE_MAX; i++) {
        const res = settleMetaRun(save, {
            won: false, stage: 1, score: 60, kills: 4, peakUnits: 4, elapsed: 20,
            affixes: [], blessingId: null,
        });
        save = res.nextSave;
        assert.ok(res.settlement.riceEarned >= 8, 'defeat still earns rice');
        if (i === 0) {
            assert.ok(res.settlement.newAchievements.includes('first_run'));
            assert.equal(res.settlement.visaFromAchievements, 1);
        }
        if (i === VISA_CHARGE_MAX - 1) {
            assert.equal(res.settlement.chargeTriggered, true);
            assert.equal(res.settlement.visaFromCharge, 1);
            assert.equal(save.visaCharge, 0);
        } else {
            assert.equal(res.settlement.chargeTriggered, false);
            assert.equal(save.visaCharge, i + 1);
        }
    }

    const visaBeforeWin = save.visaCores;
    const winRes = settleMetaRun(save, {
        won: true, stage: 1, score: 420, kills: 30, peakUnits: 22, elapsed: 72,
        affixes: ['dense_swarm', 'visa_bounty'], blessingId: 'core_hunter',
    });
    assert.ok(winRes.settlement.visaFromClear >= 2, 'first clear awards stage VISA cores');
    assert.equal(winRes.settlement.visaFromAffixAndBlessing, 2, 'affix + blessing win bonus VISA');
    assert.ok(winRes.settlement.newAchievements.includes('first_win'));
    assert.ok(winRes.settlement.newAchievements.includes('peak_20'));
    assert.ok(winRes.settlement.newAchievements.includes('heat_win'));
    assert.ok(winRes.nextSave.visaCores > visaBeforeWin);
});

test('meta talents upgrade with rice, reject insufficient rice, and respec refunds 100%', () => {
    const {
        createDefaultMetaSave, upgradeMetaTalent, respecMetaTalents, computeMetaOverview,
    } = require('../assets/scripts/meta/index.ts');
    let save = createDefaultMetaSave();
    const fail = upgradeMetaTalent(save, 'squad_start');
    assert.equal(fail.ok, false);

    save.rice = 500;
    let r = upgradeMetaTalent(save, 'squad_start');
    assert.equal(r.ok, true);
    save = r.save;
    r = upgradeMetaTalent(save, 'firepower');
    assert.equal(r.ok, true);
    save = r.save;
    assert.ok(save.rice < 500);
    const ov = computeMetaOverview(save);
    assert.equal(ov.initialUnits, 2);
    assert.ok(ov.damageMul > 1);

    const respec = respecMetaTalents(save);
    assert.equal(respec.ok, true);
    assert.equal(respec.save.rice, 500);
    assert.equal(respec.save.talents.squad_start, 0);
    assert.equal(respec.save.talents.firepower, 0);
});

test('meta armory unlocks with VISA cores, equips, and upgrades with rice', () => {
    const {
        createDefaultMetaSave, unlockMetaWeapon, equipMetaWeapon, upgradeMetaWeapon, sanitizeMetaSave,
    } = require('../assets/scripts/meta/index.ts');
    let save = createDefaultMetaSave();
    assert.equal(save.selectedWeapon, 'bushaoxin');
    assert.equal(unlockMetaWeapon(save, 'shaoxin').ok, false);
    assert.equal(equipMetaWeapon(save, 'shaoxin').ok, false);

    save.visaCores = 2;
    save.rice = 120;
    const unlocked = unlockMetaWeapon(save, 'shaoxin');
    assert.equal(unlocked.ok, true);
    assert.equal(unlocked.save.visaCores, 0);
    assert.equal(unlocked.save.equippedWeapon, 'shaoxin');
    assert.equal(unlocked.save.selectedWeapon, 'shaoxin');

    const upgraded = upgradeMetaWeapon(unlocked.save, 'shaoxin');
    assert.equal(upgraded.ok, true);
    assert.equal(upgraded.save.weaponLevels.shaoxin, 2);
    assert.ok(upgraded.save.rice < 120);

    // Legacy numeric save migration maps [0, 1, 2] cleanly to meme weapon IDs
    const migrated = sanitizeMetaSave({ unlockedWeapons: [0, 1, 2], equippedWeapon: 2, weaponLevels: [2, 3, 4] });
    assert.equal(migrated.selectedWeapon, 'hangbao');
    assert.equal(migrated.weaponLevels.hangbao, 4);
    assert.ok(migrated.unlockedWeapons.includes('shaoxin'));
});

test('infinite stages auto-unlock sequentially for free, stay within 1-2 min, and guarantee full-server identical maps', () => {
    const {
        createDefaultMetaSave, selectMetaStage, unlockMetaStage, toggleMetaAffix,
        settleMetaRun, buildRunConfigFromMeta, computeMetaOverview, getStageDef,
        upgradeMetaTalent, selectMetaHero, sanitizeMetaSave,
    } = require('../assets/scripts/meta/index.ts');

    // 1. Duration strictly 60-120s (1-2 min) across infinite stages & 5-stage themes + milestones
    for (const id of [1, 2, 3, 4, 5, 6, 10, 15, 25, 35, 60, 120]) {
        const def = getStageDef(id);
        assert.ok(def.duration >= 60 && def.duration <= 120, `stage ${id} duration=${def.duration} out of 60..120s`);
        assert.equal(def.unlockVisa, 0, `stage ${id} should not require VISA cores`);
        assert.equal(def.isMilestone, id % 5 === 0);
        if (def.isMilestone) {
            assert.ok(def.eliteStamps.length >= 4, `milestone stage ${id} should have extra elite vanguard`);
        }
    }
    assert.notEqual(getStageDef(1).themeName, getStageDef(6).themeName);
    assert.ok(getStageDef(10).baseDifficulty > getStageDef(1).baseDifficulty);
    assert.ok(
        getStageDef(15).stageHpMul > getStageDef(10).stageHpMul
        && getStageDef(10).stageHpMul > getStageDef(6).stageHpMul
        && getStageDef(6).stageHpMul > getStageDef(5).stageHpMul
        && getStageDef(5).stageHpMul > getStageDef(1).stageHpMul,
        'stageHpMul must strictly increase across stages and chapters',
    );

    // 2. Sequential unlock: cannot enter stage 2 before clearing stage 1; clearing stage 1 auto-unlocks & selects stage 2 for free
    let save = createDefaultMetaSave();
    assert.equal(save.highestClearedStage, 0);
    assert.equal(selectMetaStage(save, 2).ok, false);
    assert.equal(unlockMetaStage(save, 2).ok, false);

    // Losing stage 1 does not unlock stage 2
    const lose1 = settleMetaRun(save, {
        won: false, stage: 1, score: 100, kills: 8, peakUnits: 4, elapsed: 20, affixes: [], blessingId: null,
    });
    assert.equal(lose1.nextSave.highestClearedStage, 0);
    assert.equal(lose1.settlement.unlockedNextStage, null);
    assert.equal(selectMetaStage(lose1.nextSave, 2).ok, false);

    // Winning stage 1 auto-unlocks stage 2 without spending VISA cores and auto-advances selectedStage
    const win1 = settleMetaRun(save, {
        won: true, stage: 1, score: 400, kills: 30, peakUnits: 12, elapsed: 64, affixes: [], blessingId: null,
    });
    save = win1.nextSave;
    assert.equal(save.highestClearedStage, 1);
    assert.equal(win1.settlement.unlockedNextStage, 2);
    assert.equal(save.selectedStage, 2);
    assert.equal(selectMetaStage(save, 2).ok, true);
    assert.equal(selectMetaStage(save, 3).ok, false);

    // Legacy save migration preserves highestClearedStage & unlocks N+1
    const migrated = sanitizeMetaSave({ clearedStages: [1, 2, 3], selectedStage: 3 });
    assert.equal(migrated.highestClearedStage, 3);
    assert.equal(selectMetaStage(migrated, 4).ok, true);
    assert.equal(selectMetaStage(migrated, 5).ok, false);

    // 3. Full-server identical map: two players with different builds/affixes/blessings/timestamps get identical Stage 2 layout
    let playerA = save;
    let playerB = save;
    playerB.rice = 500;
    playerB = selectMetaHero(playerB, 'axe').save;
    playerB = upgradeMetaTalent(playerB, 'squad_start').save;
    playerB = toggleMetaAffix(playerB, 'dense_swarm').save;
    playerB = toggleMetaAffix(playerB, 'armored_tank').save;
    const ovB = computeMetaOverview(playerB);
    assert.ok(ovB.difficulty > computeMetaOverview(playerA).difficulty);
    assert.ok(ovB.riceMultiplier > computeMetaOverview(playerA).riceMultiplier);

    const cfgA = buildRunConfigFromMeta(playerA, null, 1700000000000);
    const cfgB = buildRunConfigFromMeta(playerB, 'rice_greed', 1900000000999);
    assert.equal(cfgA.runMods.enemySeed, cfgB.runMods.enemySeed);
    assert.equal(cfgA.runMods.gateSeed, cfgB.runMods.gateSeed);
    assert.equal(cfgA.runMods.stageDifficulty, cfgB.runMods.stageDifficulty);

    const mA = new ZombieGateModel();
    const mB = new ZombieGateModel();
    mA.start(cfgA.stage, { skipIntro: true, runMods: cfgA.runMods });
    mB.start(cfgB.stage, { skipIntro: true, runMods: cfgB.runMods });

    assert.deepEqual(
        mA.gates.map(g => [g.row, g.lane, g.defId]),
        mB.gates.map(g => [g.row, g.lane, g.defId]),
        'Stage N gates must be 100% identical across players',
    );
    assert.deepEqual(
        mA.weaponCrates.map(c => [c.y, c.lane, c.tier]),
        mB.weaponCrates.map(c => [c.y, c.lane, c.tier]),
        'Stage N weapon crates must be 100% identical across players',
    );
    assert.deepEqual(
        mA.enemies.map(e => [e.y, e.lane, e.kind, e.ox]),
        mB.enemies.map(e => [e.y, e.lane, e.kind, e.ox]),
        'Stage N enemy wave layout must be 100% identical across players',
    );
    // Affixes/blessings still toughen enemies (HP scaling) without shifting map layout
    const hpSumA = mA.enemies.reduce((s, e) => s + e.maxHp, 0);
    const hpSumB = mB.enemies.reduce((s, e) => s + e.maxHp, 0);
    assert.ok(hpSumB > hpSumA, `expected higher enemy HP with affixes (${hpSumB} > ${hpSumA})`);
});

test('pre-run blessings roll, reroll with rice, unlock with VISA, and inject into ZombieGateModel', () => {
    const {
        createDefaultMetaSave, rollBlessingOffer, spendRerollBlessing, unlockMetaBlessing,
        upgradeMetaTalent, unlockMetaWeapon, buildRunConfigFromMeta, BLESSING_REROLL_RICE,
    } = require('../assets/scripts/meta/index.ts');
    let save = createDefaultMetaSave();
    save.rice = 300;
    save.visaCores = 6;
    save = upgradeMetaTalent(save, 'squad_start').save;
    save = upgradeMetaTalent(save, 'squad_cap').save;
    save = upgradeMetaTalent(save, 'firepower').save;
    save = unlockMetaWeapon(save, 'shaoxin').save;
    const rare = unlockMetaBlessing(save, 'giant_school');
    assert.equal(rare.ok, true);
    save = rare.save;

    const offer = rollBlessingOffer(save);
    assert.equal(offer.length, 3);
    assert.equal(new Set(offer.map(b => b.id)).size, 3);

    const reroll = spendRerollBlessing(save);
    assert.equal(reroll.ok, true);
    assert.equal(reroll.save.rice, save.rice - BLESSING_REROLL_RICE);

    const cfg = buildRunConfigFromMeta(reroll.save, 'giant_school');
    const m = new ZombieGateModel();
    m.start(cfg.stage, { skipIntro: true, runMods: cfg.runMods });
    assert.equal(m.unitCount, 3); // 1 base + 1 talent + 1 giant_school
    assert.equal(m.maxUnits, 64); // 40 base + 8 talent + 16 giant_school
    assert.equal(m.weaponId, 'shaoxin'); // unlocked & equipped meme weapon 烧心
    assert.equal(m.weapon.name, '烧心');
    assert.equal(m.weapon.pellets, WEAPONS[0].pellets + 1);
    assert.ok(m.weapon.damage > WEAPONS[0].damage);
});

test('MetaProgressService persists to storage and recovers safely from corrupt JSON', () => {
    const { MetaProgressService, META_SAVE_KEY, createMemoryStorageAdapter } = require('../assets/scripts/meta/MetaProgressService.ts');
    const mem = createMemoryStorageAdapter();
    const svc1 = new MetaProgressService(mem);
    svc1.recordRun({
        won: true, stage: 1, score: 300, kills: 20, peakUnits: 12, elapsed: 72,
        affixes: [], blessingId: null,
    });
    const raw = mem.getItem(META_SAVE_KEY);
    assert.ok(raw && raw.length > 10);

    const svc2 = new MetaProgressService(mem);
    assert.equal(svc2.getState().stats.wins, 1);
    assert.ok(svc2.getState().rice > 0);
    assert.ok(svc2.getState().visaCores > 0);

    mem.setItem(META_SAVE_KEY, '{corrupt json!!!');
    const svc3 = new MetaProgressService(mem);
    assert.equal(svc3.getState().rice, 0);
    assert.equal(svc3.getState().version, 1);
});

test('talent awakening consumes escalating VISA cores, resets level to 0, grants permanent stats, and survives respec', () => {
    const {
        createDefaultMetaSave, upgradeMetaTalent, awakenMetaTalent, respecMetaTalents,
        computeMetaOverview, getTalentAwakenCost, settleMetaRun, TALENT_DEFS,
    } = require('../assets/scripts/meta/index.ts');
    let save = createDefaultMetaSave();
    save.rice = 5000;
    save.visaCores = 20;

    // Cannot awaken before max level
    assert.equal(awakenMetaTalent(save, 'firepower').ok, false);

    // Upgrade firepower to max (5/5)
    const powDef = TALENT_DEFS.find(t => t.id === 'firepower');
    for (let i = 0; i < powDef.maxLevel; i++) {
        const up = upgradeMetaTalent(save, 'firepower');
        assert.equal(up.ok, true);
        save = up.save;
    }
    assert.equal(save.talents.firepower, powDef.maxLevel);
    assert.equal(upgradeMetaTalent(save, 'firepower').ok, false);

    // Reject awakening when VISA cores are insufficient
    const cost0 = getTalentAwakenCost(save, 'firepower');
    assert.equal(cost0, 2);
    assert.equal(awakenMetaTalent({ ...save, visaCores: cost0 - 1 }, 'firepower').ok, false);

    // Awaken firepower -> resets level to 0, increments awaken to 1, grants permanent +25% damage
    const aw1 = awakenMetaTalent(save, 'firepower');
    assert.equal(aw1.ok, true);
    save = aw1.save;
    assert.equal(save.visaCores, 20 - cost0);
    assert.equal(save.talents.firepower, 0);
    assert.equal(save.talentAwakenings.firepower, 1);
    assert.equal(getTalentAwakenCost(save, 'firepower'), 4);

    const ovAw1Lv0 = computeMetaOverview(save);
    assert.ok(ovAw1Lv0.damageMul > computeMetaOverview(createDefaultMetaSave()).damageMul);

    // Upgrade again with rice & respec: respec refunds current rice levels but keeps awakening intact
    const riceBefore = save.rice;
    save = upgradeMetaTalent(save, 'firepower').save;
    save = upgradeMetaTalent(save, 'firepower').save;
    const respec = respecMetaTalents(save);
    assert.equal(respec.ok, true);
    assert.equal(respec.save.rice, riceBefore);
    assert.equal(respec.save.talents.firepower, 0);
    assert.equal(respec.save.talentAwakenings.firepower, 1);

    // rice_yield awakening boosts settlement rice even at level 0
    const riceDef = TALENT_DEFS.find(t => t.id === 'rice_yield');
    let rSave = createDefaultMetaSave();
    rSave.rice = 2000;
    rSave.visaCores = 5;
    for (let i = 0; i < riceDef.maxLevel; i++) rSave = upgradeMetaTalent(rSave, 'rice_yield').save;
    rSave = awakenMetaTalent(rSave, 'rice_yield').save;
    assert.equal(rSave.talents.rice_yield, 0);
    assert.equal(rSave.talentAwakenings.rice_yield, 1);
    const baseSettle = settleMetaRun(createDefaultMetaSave(), {
        won: true, stage: 1, score: 200, kills: 20, peakUnits: 10, elapsed: 64, affixes: [], blessingId: null,
    });
    const awSettle = settleMetaRun(rSave, {
        won: true, stage: 1, score: 200, kills: 20, peakUnits: 10, elapsed: 64, affixes: [], blessingId: null,
    });
    assert.ok(awSettle.settlement.riceEarned > baseSettle.settlement.riceEarned);
});

test('weapon awakening requires max level and VISA cores, resets level to 1, and permanently scales stats', () => {
    const {
        createDefaultMetaSave, unlockMetaWeapon, upgradeMetaWeapon, awakenMetaWeapon,
        computeMetaOverview, buildRunConfigFromMeta, getWeaponAwakenCost, getArmoryDef,
    } = require('../assets/scripts/meta/index.ts');
    let save = createDefaultMetaSave();
    save.rice = 3000;
    save.visaCores = 20;

    // Locked or sub-max weapons cannot awaken
    assert.equal(awakenMetaWeapon(save, 'hangbao').ok, false);
    save = unlockMetaWeapon(save, 'hangbao').save;
    assert.equal(awakenMetaWeapon(save, 'hangbao').ok, false);

    // Upgrade hangbao to LV.5
    const def = getArmoryDef('hangbao');
    for (let i = 1; i < def.maxLevel; i++) {
        save = upgradeMetaWeapon(save, 'hangbao').save;
    }
    assert.equal(save.weaponLevels.hangbao, 5);
    const cost0 = getWeaponAwakenCost(save, 'hangbao');
    assert.equal(cost0, 3);
    assert.equal(awakenMetaWeapon({ ...save, visaCores: 1 }, 'hangbao').ok, false);

    // Awaken hangbao -> resets to LV.1, awaken = 1, escalating next cost = 5
    const baseLv1 = computeMetaOverview({ ...save, weaponLevels: { ...save.weaponLevels, hangbao: 1 } });
    const aw = awakenMetaWeapon(save, 'hangbao');
    assert.equal(aw.ok, true);
    save = aw.save;
    assert.equal(save.weaponLevels.hangbao, 1);
    assert.equal(save.weaponAwakenings.hangbao, 1);
    assert.equal(getWeaponAwakenCost(save, 'hangbao'), 5);

    const ovAw = computeMetaOverview(save);
    assert.ok(ovAw.damageMul > baseLv1.damageMul * 1.25);
    assert.ok(ovAw.fireRange > baseLv1.fireRange);
    assert.equal(ovAw.equippedWeaponAwaken, 1);
    assert.equal(ovAw.equippedWeaponLevel, 1);

    const cfg = buildRunConfigFromMeta(save, null);
    assert.ok(cfg.runMods.fireRangeBonus > 0.2);

    // Can level back up to LV.5 with rice for higher peak than pre-awakening LV.5
    for (let i = 1; i < def.maxLevel; i++) {
        save = upgradeMetaWeapon(save, 'hangbao').save;
    }
    assert.equal(save.weaponLevels.hangbao, 5);
    assert.ok(computeMetaOverview(save).damageMul > ovAw.damageMul * 1.4);
});

test('hero VISA unlock progression, leveling with rice, awakening with VISA cores, and skillPowerMul scaling', () => {
    const {
        HERO_DEFS, createDefaultMetaSave, isHeroUnlocked, unlockMetaHero, selectMetaHero,
        upgradeMetaHero, awakenMetaHero, computeMetaOverview, buildRunConfigFromMeta,
        getHeroAwakenCost, getHeroDef, computeNextGoalHint, sanitizeMetaSave,
    } = require('../assets/scripts/meta/index.ts');
    const { MetaProgressService, createMemoryStorageAdapter } = require('../assets/scripts/meta/MetaProgressService.ts');

    // Default save unlocks ONLY fish; VISA unlock costs scale across tiers (0/3/6/8/12)
    let save = createDefaultMetaSave();
    assert.deepEqual(save.unlockedHeroes, ['fish']);
    assert.deepEqual(HERO_DEFS.map(h => [h.id, h.unlockVisa, h.skills.length]), [
        ['fish', 0, 1],
        ['axe', 3, 2],
        ['dragon', 6, 3],
        ['book', 8, 3],
        ['cat', 12, 3],
    ]);
    assert.equal(isHeroUnlocked(save, 'fish'), true);
    assert.equal(isHeroUnlocked(save, 'dragon'), false);
    assert.equal(selectMetaHero(save, 'dragon').ok, false, 'cannot deploy locked hero');
    assert.equal(upgradeMetaHero(save, 'dragon').ok, false, 'cannot upgrade locked hero');
    assert.equal(awakenMetaHero(save, 'dragon').ok, false, 'cannot awaken locked hero');
    assert.equal(unlockMetaHero(save, 'dragon').ok, false, 'cannot unlock without enough VISA cores');

    save.rice = 3000;
    save.visaCores = 25;
    const unlockDragon = unlockMetaHero(save, 'dragon');
    assert.equal(unlockDragon.ok, true);
    save = unlockDragon.save;
    assert.equal(save.visaCores, 19);
    assert.equal(isHeroUnlocked(save, 'dragon'), true);
    assert.equal(save.selectedHero, 'dragon');

    const baseOv = computeMetaOverview(save);
    assert.equal(baseOv.selectedHeroLevel, 1);
    assert.equal(baseOv.selectedHeroAwaken, 0);
    assert.equal(baseOv.selectedHeroSkillPowerMul, 1);
    assert.equal(awakenMetaHero(save, 'dragon').ok, false);

    // Level dragon LV.1 -> LV.5 with rice (scales both passive stats and skillPowerMul)
    const def = getHeroDef('dragon');
    for (let i = 1; i < def.maxLevel; i++) {
        const up = upgradeMetaHero(save, 'dragon');
        assert.equal(up.ok, true);
        save = up.save;
    }
    assert.equal(save.heroLevels.dragon, 5);
    assert.equal(upgradeMetaHero(save, 'dragon').ok, false);
    const lv5Ov = computeMetaOverview(save);
    assert.ok(lv5Ov.damageMul > baseOv.damageMul * 1.35);
    assert.equal(lv5Ov.maxUnits, baseOv.maxUnits + 8);
    assert.ok(lv5Ov.selectedHeroSkillPowerMul >= 1.48, `expected LV.5 skillPowerMul >= 1.48, got ${lv5Ov.selectedHeroSkillPowerMul}`);

    // Awaken dragon -> resets to LV.1, awaken = 1, grants +1 initialUnits, +10 maxUnits, +12% dmg, +22% skillPowerMul
    const cost0 = getHeroAwakenCost(save, 'dragon');
    assert.equal(cost0, 3);
    const aw = awakenMetaHero(save, 'dragon');
    assert.equal(aw.ok, true);
    save = aw.save;
    assert.equal(save.heroLevels.dragon, 1);
    assert.equal(save.heroAwakenings.dragon, 1);
    assert.equal(getHeroAwakenCost(save, 'dragon'), 5);

    const awOv = computeMetaOverview(save);
    assert.equal(awOv.initialUnits, baseOv.initialUnits + 1);
    assert.equal(awOv.maxUnits, baseOv.maxUnits + 10);
    assert.ok(awOv.damageMul > baseOv.damageMul * 1.1);
    assert.ok(awOv.selectedHeroSkillPowerMul >= 1.22, `expected awakened skillPowerMul >= 1.22, got ${awOv.selectedHeroSkillPowerMul}`);

    const cfg = buildRunConfigFromMeta(save, null);
    assert.equal(cfg.heroSkills.length, 3);
    assert.equal(cfg.heroSkillPowerMul, awOv.selectedHeroSkillPowerMul);
    const m = new ZombieGateModel();
    m.start(cfg.stage, { skipIntro: true, runMods: cfg.runMods });
    assert.equal(m.unitCount, awOv.initialUnits);
    assert.equal(m.maxUnits, awOv.maxUnits);
    assert.equal(m.skillCount, 3);
    assert.equal(m.skillPowerMul, awOv.selectedHeroSkillPowerMul);

    // Goal hint recommends unlocking affordable hero first, and hero awakening once heroes are unlocked
    const hintUnlockSave = createDefaultMetaSave();
    hintUnlockSave.unlockedWeapons = ['bushaoxin', 'shaoxin', 'hangbao', 'hongwen', 'dajieguo'];
    hintUnlockSave.unlockedBlessings = [
        'extra_squad_risk', 'overclock_gun', 'heavy_caliber', 'rice_greed',
        'safe_navigator', 'visa_overdrive', 'giant_school', 'core_hunter',
    ];
    hintUnlockSave.visaCores = 3;
    const hintUnlock = computeNextGoalHint(hintUnlockSave);
    assert.equal(hintUnlock.targetPage, 'heroes');
    assert.ok(hintUnlock.text.includes('金斧姬'));

    const hintAwakenSave = { ...hintUnlockSave, unlockedHeroes: ['fish', 'axe', 'dragon', 'book', 'cat'] };
    hintAwakenSave.heroLevels = { ...hintAwakenSave.heroLevels, fish: 5 };
    const hintAwaken = computeNextGoalHint(hintAwakenSave);
    assert.equal(hintAwaken.targetPage, 'heroes');
    assert.ok(hintAwaken.text.includes('觉醒英雄'));

    // Legacy save migration preserves unlocked default fish & any previously upgraded hero
    const migrated = sanitizeMetaSave({ rice: 80, visaCores: 4, selectedHero: 'fish' });
    assert.deepEqual(migrated.unlockedHeroes, ['fish']);
    assert.equal(migrated.heroLevels.fish, 1);
    assert.equal(migrated.heroAwakenings.fish, 0);
    assert.equal(migrated.talentAwakenings.firepower, 0);
    assert.equal(migrated.weaponAwakenings.bushaoxin, 0);
    const legacyUpgraded = sanitizeMetaSave({ selectedHero: 'gemini', heroLevels: { cat: 3 } });
    assert.equal(legacyUpgraded.selectedHero, 'cat');
    assert.equal(legacyUpgraded.unlockedHeroes.includes('cat'), true);

    // MetaProgressService persists hero unlock and awakening state
    const mem = createMemoryStorageAdapter();
    const svc = new MetaProgressService(mem);
    svc.getState().rice = 1000;
    svc.getState().visaCores = 15;
    assert.equal(svc.unlockHero('axe').ok, true);
    for (let i = 1; i < 5; i++) assert.equal(svc.upgradeHero('fish').ok, true);
    assert.equal(svc.awakenHero('fish').ok, true);
    const svcReload = new MetaProgressService(mem);
    assert.equal(svcReload.getState().unlockedHeroes.includes('axe'), true);
    assert.equal(svcReload.getState().heroAwakenings.fish, 1);
    assert.equal(svcReload.getState().heroLevels.fish, 1);
});

test('Stage 1 onboarding guarantees 2 starting units and 10-HP first crate, and interval floor overflow converts to damage', () => {
    const {
        createDefaultMetaSave, buildRunConfigFromMeta, upgradeMetaTalent,
        awakenMetaTalent, unlockMetaHero, selectMetaHero, unlockMetaWeapon, TALENT_DEFS,
    } = require('../assets/scripts/meta/index.ts');

    // 1. Fresh Stage 1 run starts with >=2 units and 10-HP first crate
    const fresh = createDefaultMetaSave();
    const s1Cfg = buildRunConfigFromMeta(fresh, null);
    assert.ok(s1Cfg.runMods.initialUnits >= 2);
    assert.equal(s1Cfg.runMods.firstCrateHp, 10);
    const m1 = new ZombieGateModel();
    m1.start(s1Cfg.stage, { skipIntro: true, runMods: s1Cfg.runMods });
    assert.ok(m1.unitCount >= 2);
    assert.equal(m1.weaponCrates[0].maxHp, 10);

    // Stage 2 does not override firstCrateHp
    const s2Save = { ...fresh, highestClearedStage: 1, selectedStage: 2 };
    const s2Cfg = buildRunConfigFromMeta(s2Save, null);
    assert.equal(s2Cfg.runMods.firstCrateHp, undefined);

    // 2. Excess intervalMul < 0.40 converts into damageMul while keeping intervalMul >= 0.40
    let fastSave = { ...fresh, rice: 50000, visaCores: 500 };
    fastSave = unlockMetaHero(fastSave, 'cat').save;
    fastSave = selectMetaHero(fastSave, 'cat').save; // intervalMul 0.86
    fastSave = unlockMetaWeapon(fastSave, 'hongwen').save; // intervalMul 0.72
    const frDef = TALENT_DEFS.find(t => t.id === 'fire_rate');
    for (let aw = 0; aw < 7; aw++) {
        for (let lv = 0; lv < frDef.maxLevel; lv++) {
            fastSave = upgradeMetaTalent(fastSave, 'fire_rate').save;
        }
        fastSave = awakenMetaTalent(fastSave, 'fire_rate').save;
    }
    const cfgNoBless = buildRunConfigFromMeta(fastSave, null);
    const cfgFastBless = buildRunConfigFromMeta(fastSave, 'overclock_gun'); // * 0.78
    assert.equal(cfgNoBless.runMods.intervalMul, 0.40);
    assert.equal(cfgFastBless.runMods.intervalMul, 0.40);
    assert.ok(cfgFastBless.runMods.damageMul > cfgNoBless.runMods.damageMul * 1.2, 'excess fire-rate speedup should convert to damage');
});

test('stages automatically cycle through blue, red, and yellow battle scene themes by chapter', () => {
    const { STAGE_THEMES, getStageDef, getStageTheme } = require('../assets/scripts/meta/index.ts');

    assert.equal(STAGE_THEMES.length, 3);
    assert.deepEqual(
        STAGE_THEMES.map(t => [t.sceneTheme, t.name]),
        [
            ['blue', '海底珊瑚隧道'],
            ['red', '地心熔岩矿道'],
            ['yellow', '太阳神殿廊道'],
        ],
    );

    assert.equal(getStageTheme(1).sceneTheme, 'blue');
    assert.equal(getStageTheme(5).sceneTheme, 'blue');
    assert.equal(getStageTheme(6).sceneTheme, 'red');
    assert.equal(getStageTheme(10).sceneTheme, 'red');
    assert.equal(getStageTheme(11).sceneTheme, 'yellow');
    assert.equal(getStageTheme(15).sceneTheme, 'yellow');
    assert.equal(getStageTheme(16).sceneTheme, 'blue');

    assert.equal(getStageDef(1).sceneTheme, 'blue');
    assert.equal(getStageDef(6).sceneTheme, 'red');
    assert.equal(getStageDef(11).sceneTheme, 'yellow');
    assert.equal(getStageDef(16).themeName, '海底珊瑚隧道·环2');
});

