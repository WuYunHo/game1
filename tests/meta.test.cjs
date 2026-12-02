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

