const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
    ZombieGateModel, ZG_RULES, WEAPONS, gateLabel, ENEMY_STATS,
    GATE_DEFS, WEAPON_CRATE_DEFS, resolveGateDef,
    composeZombieGate, laneToX, worldToScreenY, laneFromX, BOARD_COLS, BORDER_LEFT, BORDER_RIGHT,
    GATE_COLS_LEFT, GATE_COLS_RIGHT, TILE_W, FISH_DRAW_PX, ENEMY_DRAW_PX, TANK_DRAW_PX,
    play, enemy, gate,
} = require('./helpers.cjs');

test('ready state does not advance until start', () => {
    const m = new ZombieGateModel();
    m.tick(1);
    assert.equal(m.phase, 'ready');
    assert.equal(m.playerY, 0);
    assert.equal(m.unitCount, ZG_RULES.initialUnits);
});

test('start plays intro burst then enters playing without moving yet', () => {
    const { buildIntroBurstPixels } = require('../assets/scripts/ui/combat/ZombieGatePresentation.ts');
    const m = new ZombieGateModel();
    m.start();
    assert.equal(m.phase, 'intro');
    m.seedIntroBurst(buildIntroBurstPixels());
    assert.ok(m.burstPixels.length >= 40);
    const y0 = m.playerY;
    m.tick(0.05);
    assert.equal(m.playerY, y0);
    assert.equal(m.phase, 'intro');
    for (let i = 0; i < 30; i++) m.tick(0.05);
    assert.equal(m.phase, 'playing');
    assert.equal(m.burstPixels.length, 0);
});

test('first gate, enemy, and crate appear early within immediate tunnel view', () => {
    const { LEVEL_LEAD_IN } = require('../assets/scripts/core/ZombieGateLevel.ts');
    const m = play();
    const firstGate = Math.min(...m.gates.map(g => g.row));
    const firstEnemy = Math.min(...m.enemies.map(e => e.y));
    const firstCrate = Math.min(...m.weaponCrates.map(c => c.y));
    assert.ok(LEVEL_LEAD_IN <= 10, `lead-in ${LEVEL_LEAD_IN} should be short so action starts early`);
    assert.ok(firstGate > 4 && firstGate <= 15, `first gate ${firstGate} should be visible right after start`);
    assert.ok(firstEnemy > 4 && firstEnemy <= 15, `first enemy ${firstEnemy} should be visible right after start`);
    assert.ok(firstCrate > 4 && firstCrate <= 15, `first crate ${firstCrate} should be visible right after start`);
});

test('gate config table covers growth and penalty kinds', () => {
    assert.ok(GATE_DEFS.add3);
    assert.ok(GATE_DEFS.sub2);
    assert.ok(GATE_DEFS.mul2);
    assert.ok(GATE_DEFS.div2);
    assert.equal(gateLabel('sub', 2), '−2');
    assert.equal(gateLabel('div', 2), '÷2');
    assert.equal(WEAPON_CRATE_DEFS.dual.hp, 20);
    assert.equal(WEAPON_CRATE_DEFS.assault.tier, 2);
});

test('lane shifts move exactly one lane and clamp', () => {
    const m = play();
    assert.equal(m.playerCol, ZG_RULES.centerCol);
    m.shiftLane(-1);
    assert.equal(m.playerCol, ZG_RULES.centerCol - 1);
    m.setLane(99);
    assert.equal(m.playerCol, ZG_RULES.playableLastCol);
    m.setLane(0);
    assert.equal(m.playerCol, ZG_RULES.playableFirstCol);
});

test('displayCol eases toward the column after a discrete shift', () => {
    const m = play();
    const from = m.playerCol;
    m.shiftLane(-1);
    assert.equal(m.playerCol, from - 1);
    assert.equal(m.displayCol, from);
    m.tick(0.02);
    assert.ok(m.displayCol < from && m.displayCol > from - 1);
    for (let i = 0; i < 40; i++) m.tick(0.05);
    assert.ok(Math.abs(m.displayCol - (from - 1)) < 1e-6);
});

test('each gate row occupies exactly two of three lanes', () => {
    const m = play();
    const rows = new Map();
    for (const g of m.gates) {
        const list = rows.get(g.row) ?? [];
        list.push(g.lane);
        rows.set(g.row, list);
    }
    assert.ok(rows.size >= 4);
    for (const lanes of rows.values()) {
        assert.equal(lanes.length, 2);
        assert.equal(new Set(lanes).size, 2);
        for (const lane of lanes) assert.ok(lane >= 0 && lane <= 2);
    }
});

test('empty lane does not apply a gate', () => {
    const m = play();
    m.enemies = [];
    m.weaponCrates = [];
    m.gates = [
        gate({ id: 1, row: 1, lane: 0, side: 'left', defId: 'add3' }),
        gate({ id: 2, row: 1, lane: 2, side: 'right', defId: 'sub2' }),
    ];
    m.playerCol = 1;
    m.playerY = 0.99;
    m.tick(0.02);
    assert.equal(m.unitCount, ZG_RULES.initialUnits);
    assert.equal(m.gates.every(g => g.resolved), true);
});

test('add and sub gates change the squad with caps', () => {
    const m = play();
    m.enemies = [];
    m.weaponCrates = [];
    m.gates = [
        gate({ id: 1, row: 1, side: 'left', defId: 'add3' }),
        gate({ id: 2, row: 1, side: 'right', defId: 'sub2' }),
    ];
    m.playerCol = 0;
    m.playerY = 0.99;
    m.tick(0.02);
    assert.equal(m.unitCount, 4); // 1 + 3

    m.gates = [
        gate({ id: 3, row: 2, side: 'left', defId: 'sub5' }),
        gate({ id: 4, row: 2, side: 'right', defId: 'add2' }),
    ];
    m.unitCount = 8;
    m.playerCol = 0;
    m.playerY = 1.99;
    m.tick(0.02);
    assert.equal(m.unitCount, 3);
});

test('div and mul gates apply integer population changes', () => {
    const m = play();
    m.enemies = [];
    m.weaponCrates = [];
    m.unitCount = 10;
    m.gates = [
        gate({ id: 1, row: 1, side: 'right', defId: 'div2' }),
        gate({ id: 2, row: 1, side: 'left', defId: 'mul2' }),
    ];
    m.playerCol = 2;
    m.playerY = 0.99;
    m.tick(0.02);
    assert.equal(m.unitCount, 5);

    m.gates = [
        gate({ id: 3, row: 2, side: 'left', defId: 'mul2' }),
        gate({ id: 4, row: 2, side: 'right', defId: 'sub1' }),
    ];
    m.playerCol = 0;
    m.playerY = 1.99;
    m.tick(0.02);
    assert.equal(m.unitCount, 10);
});

test('level spawns map-fixed weapon crates with hp 20 and width-1 lane', () => {
    const m = play();
    assert.ok(m.weaponCrates.length >= 1);
    const crate = m.weaponCrates[0];
    assert.equal(crate.maxHp, 20);
    assert.ok(crate.lane >= 0 && crate.lane <= 2);
    assert.equal(crate.claimed, false);
});

test('fly-mouse density ramps with progress and respects difficulty', () => {
    const {
        generateEnemyRows, evaluateEnemyPlan, densityAt, ENEMY_GEN,
    } = require('../assets/scripts/core/ZombieGateLevel.ts');
    assert.ok(densityAt(0.1, 1) < densityAt(0.7, 1));
    const plan = evaluateEnemyPlan(generateEnemyRows({ difficulty: 1, seed: ENEMY_GEN.seed }));
    assert.ok(plan.early < plan.late, `early ${plan.early} should be < late ${plan.late}`);
    assert.ok(plan.total >= 180 && plan.total <= 520, `total ${plan.total}`);
    assert.ok(plan.maxPack <= 20);
    const easy = evaluateEnemyPlan(generateEnemyRows({ difficulty: 0.7, seed: 7 }));
    const hard = evaluateEnemyPlan(generateEnemyRows({ difficulty: 1.35, seed: 7 }));
    assert.ok(hard.total > easy.total, `hard ${hard.total} vs easy ${easy.total}`);

    const m = play();
    assert.ok(m.enemies.length >= 28, `spawned ${m.enemies.length}`);
    const first = Math.min(...m.enemies.map(e => e.y));
    const last = Math.max(...m.enemies.map(e => e.y));
    const early = m.enemies.filter(e => (e.y - first) / (last - first + 1e-6) < 0.25).length;
    const late = m.enemies.filter(e => (e.y - first) / (last - first + 1e-6) >= 0.55).length;
    assert.ok(early < late, `runtime early ${early} vs late ${late}`);
});

test('idle fly-mice hop then pause instead of buzzing', () => {
    const m = play();
    m.gates = [];
    m.weaponCrates = [];
    m.enemies = [
        enemy({ id: 3, kind: 'normal', state: 'idle', y: 20, lane: 0, pauseTimer: 0, hopT: 0 }),
        enemy({ id: 4, kind: 'tank', state: 'idle', y: 20, lane: 4 }),
    ];
    const fly = m.enemies[0];
    const flyY = fly.y;
    m.tick(0.02);
    assert.equal(fly.y, flyY);
    assert.ok(fly.hopT > 0, 'should start a hop after pause ends');
    // Mid-hop should lift via bounce without changing logic y.
    m.tick(0.12);
    assert.ok(fly.hopT > 0);
    assert.ok(fly.bobY > fly.fromBobY || Math.abs(fly.bobX - fly.fromBobX) > 0.001);
    // Finish hop → enter randomized pause, settle at target.
    for (let i = 0; i < 20 && fly.hopT > 0; i++) m.tick(0.05);
    assert.equal(fly.hopT, 0);
    assert.ok(fly.pauseTimer >= ZG_RULES.idlePauseMin);
    const settledX = fly.bobX;
    const settledY = fly.bobY;
    m.tick(0.05);
    assert.equal(fly.bobX, settledX);
    assert.equal(fly.bobY, settledY);
    assert.equal(m.enemies[1].bobX, 0);
    assert.equal(m.enemies[1].bobY, 0);
});

test('weapon crate takes squad damage n per pellet hit', () => {
    const m = play();
    m.gates = [];
    m.enemies = [];
    m.weaponTier = 0; // pellets = 1
    m.unitCount = 5;
    m.weaponCrates = [{
        id: 9, lane: 2, y: 2, hp: 20, maxHp: 20, tier: 1, hitFlash: 0, claimed: false,
    }];
    m.fireCooldown = 0;
    m.playerY = 0;
    m.tick(0.02);
    assert.equal(m.weaponCrates[0].hp, 15); // -5
    assert.ok(m.feedback.some(f => f.kind === 'damage' && f.text === '-5'));
});

test('assault pellets apply -n three times to a weapon crate', () => {
    const m = play();
    m.gates = [];
    m.enemies = [];
    m.weaponTier = 2; // pellets = 3, damage = 1
    m.unitCount = 4;
    m.weaponCrates = [{
        id: 9, lane: 2, y: 2, hp: 40, maxHp: 40, tier: 2, hitFlash: 0, claimed: false,
    }];
    m.fireCooldown = 0;
    m.playerY = 0;
    m.tick(0.02);
    assert.equal(m.weaponCrates[0].hp, 28); // -4 * 3
    assert.equal(m.feedback.filter(f => f.text === '-4').length, 3);
});

test('destroying a weapon crate claims its weapon tier', () => {
    const m = play();
    m.gates = [];
    m.enemies = [];
    m.weaponTier = 0;
    m.unitCount = 5;
    m.weaponCrates = [{
        id: 9, lane: 2, y: 2, hp: 5, maxHp: 20, tier: 1, hitFlash: 0, claimed: false,
    }];
    m.fireCooldown = 0;
    m.playerY = 0;
    m.tick(0.02); // -5 → claimed
    assert.equal(m.weaponCrates.length, 0);
    assert.equal(m.weaponTier, 1);
    assert.equal(m.weapon.name, WEAPONS[1].name);
});

test('gate curve keeps a 1-fish start alive on the optimal path', () => {
    const {
        generateGateRows, evaluateGatePlan, ENEMY_GEN,
    } = require('../assets/scripts/core/ZombieGateLevel.ts');
    const { BATTLE_CONFIG, resolveGateDef } = require('../assets/scripts/core/ZombieGateConfig.ts');
    const rows = generateGateRows({
        difficulty: 1,
        seed: ENEMY_GEN.gateSeed,
        startUnits: 1,
    });
    assert.equal(rows.length, BATTLE_CONFIG.gates.stamps.length);
    const plan = evaluateGatePlan(rows, 1);
    assert.ok(plan.minUnits >= 1, `optimal path died: min=${plan.minUnits}`);
    assert.ok(plan.finalUnits >= 3, `expected gentle growth, got ${plan.finalUnits}`);
    assert.ok(plan.doubleBad >= 2 && plan.doubleBad <= 4, `expected active mid/late double-penalty pressure, got ${plan.doubleBad}`);
    assert.ok(plan.forcedChoiceRows >= 3, `expected early/mid/late 3-lane forced-choice rows, got ${plan.forcedChoiceRows}`);
    const first = rows[0];
    const firstDefs = [resolveGateDef(first.left), resolveGateDef(first.right)];
    assert.ok(firstDefs.some(g => g.kind === 'add' && g.value === 1), 'first door offers +1');
    assert.ok(firstDefs.every(g => !(g.kind === 'sub' && g.value >= 2)), 'first door never −2+');
    const earlyMulRows = rows.filter(
        row => (row.row / BATTLE_CONFIG.enemies.combatLength < 0.5)
            && (resolveGateDef(row.left).kind === 'mul' || resolveGateDef(row.right).kind === 'mul'),
    );
    assert.equal(earlyMulRows.length, 0, '×2 should not appear in early half of stage');

    const m = play();
    assert.equal(m.gates.length, BATTLE_CONFIG.gates.stamps.length * 2);
});

test('squad uses 品字形 rows: leader on top, then 2, then 3', () => {
    const { squadOffset, squadLayoutBottom } = require('../assets/scripts/ui/combat/ZombieGatePresentation.ts');
    const a = squadOffset(0, 20, 18);
    const b = squadOffset(1, 20, 18);
    const c = squadOffset(2, 20, 18);
    const d = squadOffset(3, 20, 18);
    const e = squadOffset(4, 20, 18);
    const f = squadOffset(5, 20, 18);
    assert.equal(a.ox, 0);
    assert.equal(a.oy, 0);
    assert.equal(b.oy, c.oy);
    assert.ok(b.oy > a.oy, 'second row is below the leader on screen');
    assert.ok(b.ox < 0 && c.ox > 0, 'second row is a pair');
    assert.equal(d.oy, e.oy);
    assert.equal(e.oy, f.oy);
    assert.ok(d.oy > b.oy, 'third row sits further below');
    assert.equal(e.ox, 0, 'third-row middle is centered');
    assert.ok(d.ox < 0 && f.ox > 0);
    assert.equal(squadLayoutBottom(1, 18), 0);
    assert.equal(squadLayoutBottom(3, 18), b.oy);
    assert.equal(squadLayoutBottom(6, 18), d.oy);
    assert.ok(squadLayoutBottom(6, 18) > squadLayoutBottom(3, 18));
});

test('compose has no lane column tint', () => {
    const m = play();
    m.phase = 'playing';
    const commands = composeZombieGate(m, null);
    assert.equal(commands.some(c => c.id === 'laneGlow'), false);
});

test('default bullet damage is 1 and normal fly-mouse hp is 1', () => {
    assert.equal(WEAPONS[0].damage, 1);
    assert.equal(ENEMY_STATS.normal.hp, 1);
});

test('larger squad scales same-lane focus fire smoothly without one-shotting a full tank', () => {
    const m = play();
    m.gates = [];
    m.weaponCrates = [];
    m.unitCount = 10;
    m.weaponTier = 0;
    m.fireCooldown = 0;
    m.enemies = [enemy({ y: 2, hp: 6, maxHp: 6, kind: 'tank' })];
    m.playerY = 0;
    m.tick(0.02);
    // 10-unit squad concentrates up to 3x pellets on same-lane tank -> 3 dmg (survives with 3 hp, not 1-shot, not stuck at 1 dmg).
    assert.equal(m.enemies.length, 1);
    assert.equal(m.enemies[0].hp, 3);
});

test('brief post-hit grace prevents stacked contact/projectiles from insta-wiping the squad', () => {
    const m = play();
    m.gates = [];
    m.weaponCrates = [];
    m.unitCount = 5;
    m.fireCooldown = 99;
    m.playerCol = ZG_RULES.centerCol;
    m.playerY = 0;
    m.enemies = [
        enemy({ id: 701, lane: ZG_RULES.centerCol, y: 0.05, touchCost: 2, state: 'chase' }),
        enemy({ id: 702, lane: ZG_RULES.centerCol, y: 0.08, touchCost: 2, state: 'chase' }),
    ];
    m.tick(0.02);
    // Only the first collision applies damage during the brief grace window.
    assert.equal(m.unitCount, 3);
    assert.equal(m.phase, 'playing');
});

test('idle enemies do not move until aggro range', () => {
    const m = play();
    m.gates = [];
    m.weaponCrates = [];
    m.enemies = [enemy({ y: 10 })];
    m.playerY = 0;
    m.tick(0.05);
    assert.equal(m.enemies[0].state, 'idle');
    m.playerY = 7;
    m.tick(0.05);
    assert.equal(m.enemies[0].state, 'chase');
});

test('contact on the same lane subtracts units and can lose', () => {
    const m = play();
    m.gates = [];
    m.weaponCrates = [];
    m.unitCount = 2;
    m.enemies = [enemy({ y: 0.05, touchCost: 2, state: 'chase' })];
    m.playerCol = ZG_RULES.centerCol;
    m.playerY = 0;
    m.tick(0.02);
    assert.equal(m.unitCount, 0);
    assert.equal(m.phase, 'lost');
});

test('surviving until duration wins', () => {
    const m = play();
    m.gates = [];
    m.enemies = [];
    m.weaponCrates = [];
    m.elapsed = ZG_RULES.duration - 0.01;
    m.tick(0.02);
    assert.equal(m.phase, 'won');
});


test('unified BATTLE_CONFIG defines enemy stats, weapon tiers, and scales to stage duration', () => {
    const {
        BATTLE_CONFIG, ENEMY_DEFS, WEAPON_DEFS, WEAPON_CRATE_DEFS, computeCombatLength,
    } = require('../assets/scripts/core/ZombieGateConfig.ts');

    assert.equal(ENEMY_DEFS.normal.hp, 1);
    assert.equal(ENEMY_DEFS.normal.attackMode, 'contact_chase');
    assert.equal(ENEMY_DEFS.normal.attackPower, 0.5);
    assert.equal(ENEMY_DEFS.tank.hp, 8);
    assert.equal(ENEMY_DEFS.tank.attackPower, 1.5);
    assert.ok(ENEMY_DEFS.tank.score > ENEMY_DEFS.normal.score);
    assert.equal(WEAPON_DEFS.length, WEAPONS.length);
    assert.equal(WEAPON_CRATE_DEFS.dual.hp, BATTLE_CONFIG.weapons.length > 0 ? 20 : -1);

    const m = new ZombieGateModel();
    m.start(3, { skipIntro: true, runMods: { duration: 80 } });
    const finishRow = m.finishRow;
    const combatLength = computeCombatLength(m.duration);
    const lastEnemyY = Math.max(...m.enemies.map(e => e.y));
    const lastGateRow = Math.max(...m.gates.map(g => g.row));
    const lastCrateY = Math.max(...m.weaponCrates.map(c => c.y));
    assert.ok(combatLength > BATTLE_CONFIG.pacing.defaultCombatLength);
    assert.ok(lastEnemyY > finishRow - 28 && lastEnemyY < finishRow, `lastEnemyY=${lastEnemyY}, finishRow=${finishRow}`);
    assert.ok(lastGateRow > finishRow - 38 && lastGateRow < finishRow, `lastGateRow=${lastGateRow}, finishRow=${finishRow}`);
    assert.ok(lastCrateY > finishRow - 55 && lastCrateY < finishRow, `lastCrateY=${lastCrateY}, finishRow=${finishRow}`);
});

test('forward speed accelerates over match progress and lands near finishRow', () => {
    const m = play();
    m.gates = [];
    m.enemies = [];
    m.weaponCrates = [];
    const startSpeed = m.currentForwardSpeed;
    for (let i = 0; i < 400; i++) m.tick(0.05); // 20s
    const midSpeed = m.currentForwardSpeed;
    for (let i = 0; i < 1045 && m.phase === 'playing'; i++) m.tick(0.05); // finish 72s
    assert.ok(midSpeed > startSpeed, `midSpeed ${midSpeed} > startSpeed ${startSpeed}`);
    assert.equal(m.phase, 'won');
    assert.ok(Math.abs(m.playerY - m.finishRow) < 1.5, `playerY ${m.playerY} vs finishRow ${m.finishRow}`);
});

test('shooting same-lane gates upgrades them from penalty to growth and up to mul2', () => {
    const m = play();
    m.enemies = [];
    m.weaponCrates = [];
    m.unitCount = 4; // capped at maxSquadDamageScale=2 per hit -> 2 dmg per volley
    m.playerCol = 1;
    m.playerY = 0;
    const gSame = gate({
        id: 101, row: 4, lane: 1, side: 'left', defId: 'sub1',
        charge: 0, chargeStep: 6, upgrades: 0, shootable: true,
    });
    const gOther = gate({
        id: 102, row: 4, lane: 0, side: 'right', defId: 'sub2',
        charge: 0, chargeStep: 6, upgrades: 0, shootable: true,
    });
    m.gates = [gSame, gOther];
    for (let i = 0; i < 3; i++) {
        m.fireCooldown = 0;
        m.tick(0.02); // 3 * 2 = 6 charge -> upgrades -1 -> +1
    }
    assert.equal(gSame.kind, 'add');
    assert.equal(gSame.good, true);
    assert.ok(gSame.value >= 1, `expected upgraded add value, got ${gSame.value}`);
    assert.equal(gOther.kind, 'sub');
    assert.equal(gOther.value, 2);

    const gMul = gate({
        id: 103, row: 4, lane: 1, side: 'left', defId: 'add5',
        charge: 0, chargeStep: 6, upgrades: 0, shootable: true,
    });
    m.gates = [gMul];
    for (let i = 0; i < 3; i++) {
        m.fireCooldown = 0;
        m.tick(0.02);
    }
    assert.equal(gMul.kind, 'mul');
    assert.equal(gMul.value, 2);
});

test('hero-bound active skills (1/2/3/3/3), tightened cooldowns/charges, 12 bespoke mechanics, and cat strongest overall', () => {
    const {
        BATTLE_CONFIG, HERO_SKILL_DEFS, HERO_SKILL_LOADOUTS, getHeroSkillDefs,
    } = require('../assets/scripts/core/ZombieGateConfig.ts');
    const {
        createDefaultMetaSave, unlockMetaHero, selectMetaHero, upgradeMetaHero,
        buildRunConfigFromMeta, upgradeMetaTalent, unlockMetaWeapon, upgradeMetaWeapon, TALENT_DEFS,
    } = require('../assets/scripts/meta/index.ts');

    // 1. Skill counts strictly match: fish=1, axe=2, dragon=3, book=3, cat=3
    assert.deepEqual(
        ['fish', 'axe', 'dragon', 'book', 'cat'].map(id => getHeroSkillDefs(id).length),
        [1, 2, 3, 3, 3],
    );
    assert.equal(Object.keys(HERO_SKILL_DEFS).length, 12);
    for (const def of Object.values(HERO_SKILL_DEFS)) {
        if (def.resource === 'cooldown') {
            assert.ok(def.cooldown >= 22, `${def.id} cooldown ${def.cooldown}s must be >= 22s`);
            assert.ok(def.killCooldownTrim > 0 && def.killCooldownTrim <= 0.05, `${def.id} killCooldownTrim ${def.killCooldownTrim} must be tightened to <= 0.05s`);
        } else {
            assert.ok(def.maxCharge >= 68, `${def.id} maxCharge ${def.maxCharge} must be >= 68`);
            assert.equal(def.startCharge, 0, `${def.id} startCharge must be 0`);
        }
    }

    const startHero = (heroId, skillPowerMul = 1) => {
        const m = new ZombieGateModel();
        m.start(1, { skipIntro: true, runMods: { heroId, skillPowerMul } });
        m.gates = [];
        m.enemies = [];
        m.weaponCrates = [];
        m.fireCooldown = 99;
        return m;
    };

    // 2. 大肥鱼 (fish): strictly 1 skill (fish_tide), cannot use slot 1/2 or legacy focus/shield
    const mFish = startHero('fish');
    assert.equal(mFish.skillCount, 1);
    assert.equal(mFish.canUseSkill('focus'), false);
    assert.equal(mFish.canUseSkill('shield'), false);
    assert.equal(mFish.triggerSkillSlot(1), false);
    assert.equal(mFish.triggerSkillSlot(2), false);
    assert.equal(mFish.canUseSkillSlot(0), false, 'fish_tide starts at 0 charge');
    mFish.skillStates[0].charge = mFish.skillStates[0].maxCharge;
    mFish.enemies = [
        enemy({ id: 201, kind: 'normal', lane: 0, y: mFish.playerY + 5, hp: 10, maxHp: 10 }),
        enemy({ id: 202, kind: 'rusher', attackMode: 'dash_charge', dashState: 'dashing', lane: 1, y: mFish.playerY + 6, hp: 30, maxHp: 30 }),
        enemy({ id: 203, kind: 'guardian', attackMode: 'contact_hold', lane: 2, y: mFish.playerY + 6, hp: 1800, maxHp: 1800 }),
    ];
    mFish.enemyProjectiles = [{ id: 204, lane: 2, y: mFish.playerY + 4, speed: 3, damage: 1, color: '#8ef056' }];
    mFish.weaponCrates = [{ id: 205, lane: 1, y: mFish.playerY + 5, hp: 20, maxHp: 20, tier: 1, hitFlash: 0, claimed: false }];
    assert.equal(mFish.triggerSkillSlot(0), true);
    assert.equal(mFish.skillStates[0].charge, 0, 'casting fish_tide must not refill itself from its own kills');
    assert.equal(mFish.enemyProjectiles.length, 0);
    assert.ok(mFish.weaponCrates[0].hp < 20);
    const fishRusher = mFish.enemies.find(e => e.id === 202);
    assert.ok(fishRusher && fishRusher.y >= mFish.playerY + 8.4, 'fish_tide should knock back surviving non-guardians +2.5 rows');
    assert.equal(fishRusher.dashState, 'none', 'fish_tide should interrupt rusher dash');
    const fishGuard = mFish.enemies.find(e => e.id === 203);
    assert.ok(fishGuard && Math.abs(fishGuard.y - (mFish.playerY + 6)) < 0.01, 'fish_tide must not knock back guardian');

    // 3. 金斧姬 (axe): 2 skills (axe_cleave execute + vuln, axe_berserk shield + >=2 kill reinforce) + tightened killCooldownTrim
    const mAxe = startHero('axe');
    assert.equal(mAxe.skillCount, 2);
    assert.equal(mAxe.triggerSkillSlot(2), false);
    mAxe.playerCol = 1;
    mAxe.enemies = [
        enemy({ id: 211, kind: 'tank', lane: 1, y: mAxe.playerY + 4, hp: 40, maxHp: 40 }),
        enemy({ id: 212, kind: 'normal', lane: 2, y: mAxe.playerY + 4, hp: 25, maxHp: 25 }),
    ];
    assert.equal(mAxe.triggerSkill('axe_cleave'), true);
    assert.equal(mAxe.triggerSkill('axe_cleave'), false, 'axe_cleave on cooldown');
    const tankAfterCleave = mAxe.enemies.find(e => e.id === 211);
    const normAfterCleave = mAxe.enemies.find(e => e.id === 212);
    assert.ok(tankAfterCleave && tankAfterCleave.hp < 10, `expected 1.75x execute on tank, hp=${tankAfterCleave?.hp}`);
    assert.ok(normAfterCleave && normAfterCleave.vulnTimer > 3.5 && normAfterCleave.vulnMul >= 1.35);
    // Kills while activeTimer > 0 must NOT trim CD; kills after active ends trim only 0.04s
    const cdWhileActive = mAxe.skillStates[0].cooldown;
    mAxe.enemies = [enemy({ id: 213, kind: 'normal', lane: 1, y: mAxe.playerY + 2, hp: 1, maxHp: 1 })];
    mAxe.fireCooldown = 0;
    mAxe.tick(0.02);
    assert.ok(Math.abs(mAxe.skillStates[0].cooldown - (cdWhileActive - 0.02)) < 0.005, 'kills during activeTimer must not trim CD');
    mAxe.skillStates[0].activeTimer = 0;
    const cdAfterActive = mAxe.skillStates[0].cooldown;
    mAxe.enemies = [enemy({ id: 214, kind: 'normal', lane: 1, y: mAxe.playerY + 2, hp: 1, maxHp: 1 })];
    mAxe.fireCooldown = 0;
    mAxe.tick(0.02);
    assert.ok(Math.abs(mAxe.skillStates[0].cooldown - (cdAfterActive - 0.02 - 0.04)) < 0.005, 'kill after active ends should trim exact 0.04s');

    // axe_berserk: shield ram kills >=2 -> +1 squad unit when buff ends
    mAxe.unitCount = 4;
    mAxe.fireCooldown = 99;
    assert.equal(mAxe.triggerSkill('axe_berserk'), true);
    assert.ok(mAxe.currentForwardSpeed > mAxe.baseForwardSpeed);
    mAxe.enemies = [
        enemy({ id: 215, lane: mAxe.playerCol, y: mAxe.playerY + 0.04, hp: 4, maxHp: 4, state: 'chase' }),
        enemy({ id: 216, lane: mAxe.playerCol, y: mAxe.playerY + 0.05, hp: 4, maxHp: 4, state: 'chase' }),
    ];
    mAxe.enemyProjectiles = [{ id: 217, lane: mAxe.playerCol, y: mAxe.playerY + 0.05, speed: 3, damage: 2, color: '#8ef056' }];
    mAxe.tick(0.02);
    assert.equal(mAxe.unitCount, 4, 'berserk shield prevents contact & projectile losses');
    assert.equal(mAxe.berserkKills, 2);
    mAxe.shieldTimer = 0.02;
    mAxe.tick(0.05);
    assert.equal(mAxe.unitCount, 5, 'berserk ending with >=2 kills awards +1 squad unit');

    // 4. 银鳞龙 (dragon): 3 skills (reinforce, continuous breath, squad-scaled slow domain)
    const mDragon = startHero('dragon');
    assert.equal(mDragon.skillCount, 3);
    const basePellets = mDragon.weapon.pellets;
    mDragon.unitCount = 5;
    assert.equal(mDragon.triggerSkill('dragon_reinforce'), true);
    assert.equal(mDragon.unitCount, 8);
    assert.equal(mDragon.weapon.pellets, basePellets + 1);
    mDragon.enemyProjectiles = [{ id: 221, lane: 1, y: mDragon.playerY + 4, speed: 3, damage: 1, color: '#8ef056' }];
    mDragon.enemies = [
        enemy({ id: 222, lane: 1, y: mDragon.playerY + 5, hp: 30, maxHp: 30 }),
        enemy({ id: 223, lane: 0, y: mDragon.playerY + 5, hp: 30, maxHp: 30 }),
    ];
    assert.equal(mDragon.triggerSkill('dragon_breath'), true);
    assert.equal(mDragon.enemyProjectiles.length, 0, 'dragon_breath melts enemy projectiles');
    assert.ok(mDragon.enemies[0].hp < mDragon.enemies[1].hp, 'dragon_breath deals double burn on player lane');
    const hpAfterPulse1 = mDragon.enemies[0].hp;
    for (let i = 0; i < 10; i++) mDragon.tick(0.05); // 0.5s -> triggers 2nd pulse
    assert.ok(mDragon.enemies[0].hp < hpAfterPulse1, 'dragon_breath pulses repeatedly over duration');
    mDragon.skillStates[2].charge = mDragon.skillStates[2].maxCharge;
    mDragon.unitCount = 20;
    mDragon.enemies = [enemy({ id: 224, lane: 1, y: mDragon.playerY + 7, hp: 40, maxHp: 40 })];
    assert.equal(mDragon.triggerSkill('dragon_domain'), true);
    assert.ok(mDragon.enemies[0].hp <= 15, 'dragon_domain damage scales with squad unitCount');
    assert.ok(mDragon.slowFieldTimer > 4.5 && mDragon.slowFieldFactor <= 0.41);

    // 5. 小书灵 (book): 3 skills (gate rewrite respects shootable:false, frost interrupts dash, beam awards bonus score/combo)
    const mBook = startHero('book');
    assert.equal(mBook.skillCount, 3);
    const shootableGate = gate({ id: 231, row: 6, lane: 0, side: 'left', defId: 'sub2', shootable: true });
    const forcedGate = gate({ id: 232, row: 8, lane: 1, side: 'right', defId: 'sub10', shootable: false });
    mBook.gates = [shootableGate, forcedGate];
    mBook.weaponCrates = [{ id: 233, lane: 2, y: 7, hp: 20, maxHp: 20, tier: 1, hitFlash: 0, claimed: false }];
    assert.equal(mBook.triggerSkill('book_rewrite'), true);
    assert.equal(shootableGate.value, 1, 'book_rewrite upgrades shootable gate');
    assert.equal(forcedGate.value, 10, 'book_rewrite must NEVER upgrade shootable:false forced-choice gate');
    assert.ok(mBook.weaponCrates[0].hp <= 10, 'book_rewrite hacks crates');
    assert.ok(mBook.fullLaneAimTimer > 4.0 && mBook.fireRange > ZG_RULES.fireRange + 2.0);
    mBook.enemies = [enemy({ id: 234, kind: 'rusher', attackMode: 'dash_charge', dashState: 'dashing', lane: 0, y: 6, hp: 20, maxHp: 20 })];
    assert.equal(mBook.triggerSkill('book_frost'), true);
    assert.equal(mBook.enemies[0].dashState, 'none');
    assert.ok(mBook.slowFieldFactor <= 0.26);
    mBook.skillStates[2].charge = mBook.skillStates[2].maxCharge;
    mBook.enemies = Array.from({ length: 4 }, (_, idx) =>
        enemy({ id: 240 + idx, kind: 'normal', lane: idx % 3, y: 5 + idx, hp: 10, maxHp: 10 }),
    );
    assert.equal(mBook.triggerSkill('book_beam'), true);
    assert.equal(mBook.enemies.length, 0);
    assert.equal(mBook.combo, 8, 'book_beam awards +1 extra combo per kill (4 kills -> 8 combo -> Fever)');
    assert.equal(mBook.feverActive, true);

    // 6. 星瞳猫 (cat): 3 skills — prism full-lane overdrive + 2x gate charge, phase shield/slow/gate/reinforce, nova 2-stage + fever + reinforce + 35% CD refresh
    const mCat = startHero('cat', 1.36);
    assert.equal(mCat.skillCount, 3);
    const catBaseInt = mCat.weapon.interval;
    const catBaseDmg = mCat.weapon.damage;
    const catBasePellets = mCat.weapon.pellets;
    assert.equal(mCat.triggerSkill('cat_prism'), true);
    assert.ok(mCat.weapon.interval < catBaseInt * 0.6);
    assert.ok(mCat.weapon.damage > catBaseDmg * 1.6);
    assert.equal(mCat.weapon.pellets, catBasePellets + 2);
    assert.equal(mCat.gateChargeMul, 2.0);
    assert.equal(mCat.triggerSkill('cat_phase'), true);
    assert.ok(mCat.shieldTimer > 4.0 && mCat.slowFieldTimer > 4.0 && mCat.unitCount >= 3);
    const prismCdBeforeNova = mCat.skillStates[0].cooldown;
    const phaseCdBeforeNova = mCat.skillStates[1].cooldown;
    mCat.skillStates[2].charge = mCat.skillStates[2].maxCharge;
    mCat.fireCooldown = 99;
    mCat.enemies = [enemy({ id: 251, kind: 'elite', lane: 1, y: 8, hp: 200, maxHp: 200 })];
    const unitsBeforeNova = mCat.unitCount;
    assert.equal(mCat.triggerSkill('cat_nova'), true);
    assert.ok(mCat.unitCount > unitsBeforeNova, 'cat_nova reinforces squad');
    assert.equal(mCat.feverActive, true, 'cat_nova triggers Fever');
    assert.ok(mCat.skillStates[0].cooldown < prismCdBeforeNova * 0.7, 'cat_nova refreshes 35% of cat_prism CD');
    assert.ok(mCat.skillStates[1].cooldown < phaseCdBeforeNova * 0.7, 'cat_nova refreshes 35% of cat_phase CD');
    const hpAfterStage1 = mCat.enemies[0].hp;
    assert.ok(hpAfterStage1 < 140, `cat_nova stage1 heavy burst expected hp<140, got ${hpAfterStage1}`);
    for (let i = 0; i < 15; i++) mCat.tick(0.05); // 0.75s -> triggers 0.55s aftershock
    assert.ok(mCat.enemies[0].hp < hpAfterStage1 - 15, 'cat_nova delayed aftershock deals stage-2 burst');

    // 7. Quantitative benchmark: cat (星瞳猫) achieves strongest overall combat score across all 5 heroes
    const runHeroBenchmark = (heroId) => {
        let s = { ...createDefaultMetaSave(), rice: 99999, visaCores: 999, selectedStage: 5, highestClearedStage: 5 };
        for (const t of TALENT_DEFS) {
            for (let i = 0; i < Math.min(2, t.maxLevel); i++) s = upgradeMetaTalent(s, t.id).save;
        }
        s = unlockMetaWeapon(s, 'hangbao').save;
        s = upgradeMetaWeapon(s, 'hangbao').save;
        if (heroId !== 'fish') s = unlockMetaHero(s, heroId).save;
        s = selectMetaHero(s, heroId).save;
        s = upgradeMetaHero(s, heroId).save;
        const cfg = buildRunConfigFromMeta(s, null);
        const m = new ZombieGateModel();
        m.start(cfg.stage, { skipIntro: true, runMods: cfg.runMods });
        for (let step = 0; step < 3000 && m.phase === 'playing'; step++) {
            const pending = m.gates.filter(g => !g.resolved).sort((a, b) => a.row - b.row);
            if (pending.length > 0) {
                const row = pending[0].row;
                const rowGates = pending.filter(g => Math.abs(g.row - row) < 1e-6);
                let bestLane = 1;
                let bestScore = -1e9;
                for (const l of [0, 1, 2]) {
                    const g = rowGates.find(x => x.lane === l);
                    let sc = 0;
                    if (g) {
                        if (g.kind === 'add') sc = g.value + (cfg.runMods.goodGateBonus ?? 0);
                        else if (g.kind === 'sub') sc = -Math.min(m.unitCount, g.value);
                        else if (g.kind === 'mul') sc = m.unitCount * (g.value - 1);
                        else sc = Math.floor(m.unitCount / Math.max(1, g.value)) - m.unitCount;
                    } else {
                        const b = m.enemies.find(e => e.kind === 'guardian' && e.lane === l && Math.abs(e.y - row) < 1.5);
                        sc = b ? -(b.touchCost ?? 10) : 0;
                    }
                    if (sc > bestScore) { bestScore = sc; bestLane = l; }
                }
                m.setLane(bestLane);
            }
            const nearby = m.enemies.filter(e => e.y > m.playerY && e.y - m.playerY < 11).length;
            if (nearby >= 3) {
                for (let slot = 0; slot < m.skillCount; slot++) {
                    if (m.canUseSkillSlot(slot)) m.triggerSkillSlot(slot);
                }
            }
            m.tick(0.05);
        }
        return { heroId, phase: m.phase, score: m.score, kills: m.kills, endUnits: m.unitCount };
    };
    const results = ['fish', 'axe', 'dragon', 'book', 'cat'].map(runHeroBenchmark);
    const catRes = results.find(r => r.heroId === 'cat');
    assert.equal(catRes.phase, 'won', `cat must clear Stage 5 benchmark: ${JSON.stringify(catRes)}`);
    for (const r of results) {
        if (r.heroId === 'cat') continue;
        assert.ok(
            catRes.score >= r.score && catRes.endUnits >= r.endUnits,
            `cat (${JSON.stringify(catRes)}) should be strongest overall vs ${r.heroId} (${JSON.stringify(r)})`,
        );
    }
});

test('rusher dash_charge, spitter ranged_spit, and elite kill reward behave properly', () => {
    const m = play();
    m.gates = [];
    m.weaponCrates = [];
    m.unitCount = 5;
    m.fireCooldown = 99; // pause player shooting while testing enemy behaviors

    // Rusher: enters windup then dashes straight without lane-switching
    m.enemies = [enemy({
        id: 401, kind: 'rusher', attackMode: 'dash_charge', lane: 0, displayLane: 0,
        y: m.playerY + 6, hp: 2, maxHp: 2, state: 'idle', dashState: 'none', windupTimer: 0,
    })];
    m.playerCol = 2;
    m.tick(0.05);
    assert.equal(m.enemies[0].state, 'chase');
    assert.equal(m.enemies[0].dashState, 'windup');
    for (let i = 0; i < 16; i++) m.tick(0.05); // finish 0.65s windup + dash
    assert.equal(m.enemies[0].dashState, 'dashing');
    assert.equal(m.enemies[0].lane, 0, 'rusher should stay locked in its dash lane');

    // Spitter: fires ranged projectile toward player lane
    m.enemies = [enemy({
        id: 402, kind: 'spitter', attackMode: 'ranged_spit', lane: 2, displayLane: 2,
        y: m.playerY + 6, hp: 2, maxHp: 2, state: 'chase', spitCooldown: 0.01,
    })];
    m.tick(0.05);
    assert.equal(m.enemyProjectiles.length, 1);
    const projY0 = m.enemyProjectiles[0].y;
    m.tick(0.05);
    assert.ok(m.enemyProjectiles[0].y < projY0);

    // Elite kill awards +killRewardUnits and wave charge
    const { ENEMY_DEFS } = require('../assets/scripts/core/ZombieGateConfig.ts');
    m.enemies = [enemy({
        id: 403, kind: 'elite', attackMode: 'contact_chase', lane: 2, displayLane: 2,
        y: m.playerY + 2, hp: 1, maxHp: 26, state: 'chase',
    })];
    m.enemyProjectiles = [];
    const unitsBefore = m.unitCount;
    const waveBefore = m.waveCharge;
    m.fireCooldown = 0;
    m.tick(0.02);
    assert.equal(m.unitCount, unitsBefore + ENEMY_DEFS.elite.killRewardUnits);
    assert.ok(m.waveCharge > waveBefore);
});

test('wave peaks boost climax density and mid/late crates spawn opposite good gates with guards', () => {
    const { densityAt } = require('../assets/scripts/core/ZombieGateLevel.ts');
    assert.ok(densityAt(0.88, 1) > densityAt(0.69, 1), 'climax should surge higher than pre-climax breather');

    const m = play();
    const elites = m.enemies.filter(e => e.kind === 'elite');
    assert.ok(elites.length >= 2, `expected mid-run and climax elites, got ${elites.length}`);
    const assaultCrates = m.weaponCrates.filter(c => c.tier === 2);
    assert.ok(assaultCrates.length >= 1);
    for (const c of assaultCrates) {
        const hasGuard = m.enemies.some(e => e.lane === c.lane && e.y < c.y && c.y - e.y <= 2.5);
        assert.equal(hasGuard, true, `assault crate at y=${c.y} lane=${c.lane} should have a guard`);
    }
});


test('progressive enemy hp scaling, lane-focused aiming, and long-range spitter pressure', () => {
    const { ENEMY_DEFS, enemyHpAt } = require('../assets/scripts/core/ZombieGateConfig.ts');
    assert.equal(enemyHpAt('normal', 0.05, 1), 1);
    assert.ok(enemyHpAt('tank', 0.9, 1) > enemyHpAt('tank', 0.05, 1));
    assert.ok(enemyHpAt('elite', 0.9, 1) >= 40);
    assert.ok(ENEMY_DEFS.spitter.aggroRange > ZG_RULES.fireRange);

    const m = play();
    m.gates = [];
    m.weaponCrates = [];
    m.unitCount = 1;
    m.weaponTier = 0;
    m.playerCol = 1;
    m.playerY = 0;

    const adjEnemy = enemy({ id: 501, lane: 0, displayLane: 0, y: 2, hp: 5, maxHp: 5 });
    const farEnemy = enemy({ id: 502, lane: 2, displayLane: 2, y: 2, hp: 5, maxHp: 5 });
    m.playerCol = 0;
    m.enemies = [adjEnemy, farEnemy];
    // adjEnemy is on same lane (0) -> full 1 dmg; farEnemy is 2 lanes away -> not targeted.
    m.fireCooldown = 0;
    m.tick(0.02);
    assert.equal(adjEnemy.hp, 4);
    assert.equal(farEnemy.hp, 5, 'two lanes away enemy should not be auto-sniped');

    // Now place adjEnemy 1 lane away (lane 1 while playerCol = 0) -> reduced cross-lane dmg.
    const sideEnemy = enemy({ id: 503, lane: 1, displayLane: 1, y: 2, hp: 5, maxHp: 5, laneStepTimer: 1 });
    m.enemies = [sideEnemy];
    m.fireCooldown = 0;
    m.tick(0.02);
    assert.ok(sideEnemy.hp > 4 && sideEnemy.hp < 5, `expected reduced off-lane damage, got hp=${sideEnemy.hp}`);
});

test('combat juice: multi-origin barrage, >16 squad synergy, particles, shake, and AudioFeedback', () => {
    const { BATTLE_CONFIG } = require('../assets/scripts/core/ZombieGateConfig.ts');
    const { AudioFeedback } = require('../assets/scripts/platform/AudioFeedback.ts');

    assert.equal(BATTLE_CONFIG.gates.shootable.hitsPerStep, 6);

    // 1. Multi-origin barrage & multi-pellet fan spread
    const m = play();
    m.gates = [];
    m.weaponCrates = [];
    m.unitCount = 6;
    m.weaponTier = 1; // pellets = 2
    m.enemies = [enemy({ id: 601, lane: m.playerCol, y: 2, hp: 50, maxHp: 50, kind: 'elite' })];
    m.fireCooldown = 0;
    m.tick(0.02);
    const fromOffsets = new Set(m.shots.map(s => s.fromOffsetX));
    const toOffsets = new Set(m.shots.map(s => s.toOffsetX));
    assert.ok(fromOffsets.size >= 3, `expected multi-origin shots, got ${fromOffsets.size}`);
    assert.ok(toOffsets.size >= 2, `expected multi-pellet fan spread, got ${toOffsets.size}`);

    // 2. >16 units squad synergy scales single-hit damage beyond 16 visual guns
    const m16 = play();
    m16.gates = [];
    m16.weaponCrates = [];
    m16.unitCount = 16;
    m16.weaponTier = 0;
    m16.enemies = [enemy({ id: 602, lane: m16.playerCol, y: 2, hp: 50, maxHp: 50, kind: 'elite' })];
    m16.fireCooldown = 0;
    m16.tick(0.02);
    const dmg16 = 50 - m16.enemies[0].hp;

    const m26 = play();
    m26.gates = [];
    m26.weaponCrates = [];
    m26.unitCount = 26;
    m26.weaponTier = 0;
    m26.enemies = [enemy({ id: 603, lane: m26.playerCol, y: 2, hp: 50, maxHp: 50, kind: 'elite' })];
    m26.fireCooldown = 0;
    m26.tick(0.02);
    const dmg26 = 50 - m26.enemies[0].hp;
    assert.ok(dmg26 > dmg16, `expected >16 synergy (${dmg26} > ${dmg16})`);

    // 3. Death burst particles, cameraShake, and SFX queue draining
    const mFx = play();
    mFx.gates = [
        gate({ id: 610, row: 1.01, lane: 1, side: 'left', defId: 'mul2' }),
        gate({ id: 611, row: 1.01, lane: 0, side: 'right', defId: 'sub1' }),
    ];
    mFx.unitCount = 6;
    mFx.weaponCrates = [{
        id: 612, lane: 1, y: 2, hp: 4, maxHp: 20, tier: 1, hitFlash: 0, claimed: false,
    }];
    mFx.enemies = [enemy({ id: 613, lane: 1, y: 1.6, hp: 1, maxHp: 1, kind: 'normal' })];
    mFx.playerCol = 1;
    mFx.playerY = 0.99;
    mFx.fireCooldown = 0;
    mFx.tick(0.02);
    assert.ok(mFx.particles.length >= 10, `expected burst particles, got ${mFx.particles.length}`);
    assert.ok(mFx.cameraShake > 0.2, `expected cameraShake > 0.2, got ${mFx.cameraShake}`);
    assert.ok(mFx.squadPopTimer > 0, 'expected squadPopTimer on mul2 gate');

    const sfxEvents = mFx.drainSfxEvents();
    const types = new Set(sfxEvents.map(e => e.type));
    assert.ok(types.has('gate_good'));
    assert.ok(types.has('shot'));
    assert.ok(types.has('kill'));
    assert.ok(types.has('crate_break'));
    assert.equal(mFx.drainSfxEvents().length, 0, 'drainSfxEvents should clear queue');

    // Headless AudioFeedback consumes events safely without crashing
    const audio = new AudioFeedback();
    audio.unlock();
    audio.consume(sfxEvents);
    audio.playUiClick();

    // Shake and particles decay cleanly over time
    for (let i = 0; i < 30; i++) mFx.tick(0.04);
    assert.equal(mFx.cameraShake, 0);
    assert.equal(mFx.particles.length, 0);
});

test('halved enemy damage accumulates fractional 0.5 hits and 2x horde density scales', () => {
    const { generateEnemyRows, evaluateEnemyPlan, ENEMY_GEN } = require('../assets/scripts/core/ZombieGateLevel.ts');
    const plan = evaluateEnemyPlan(generateEnemyRows({ difficulty: 1, seed: ENEMY_GEN.seed }));
    assert.ok(plan.total >= 200, `expected 2x horde total >= 200, got ${plan.total}`);

    // Normal 0.5 damage grazes on first hit (no unit loss, keeps combo), then subtracts 1 on second hit
    const m = play();
    m.gates = [];
    m.weaponCrates = [];
    m.fireCooldown = 99;
    m.unitCount = 5;
    m.combo = 4;
    m.comboTimer = 3;
    m.playerCol = ZG_RULES.centerCol;
    m.playerY = 0;
    m.enemies = [enemy({ id: 801, kind: 'normal', lane: ZG_RULES.centerCol, y: 0.05, touchCost: 0.5, state: 'chase' })];
    m.tick(0.02);
    assert.equal(m.unitCount, 5, 'first 0.5 hit only grazes');
    assert.equal(m.damageRemainder, 0.5);
    assert.equal(m.combo, 4, 'graze should preserve combo');

    // Wait out grace timer and take second 0.5 hit -> loses 1 unit cleanly
    for (let i = 0; i < 8; i++) m.tick(0.05);
    m.enemies = [enemy({ id: 802, kind: 'normal', lane: ZG_RULES.centerCol, y: m.playerY + 0.05, touchCost: 0.5, state: 'chase' })];
    m.tick(0.02);
    assert.equal(m.unitCount, 4);
    assert.equal(m.damageRemainder, 0);

    // Tank 1.5 damage subtracts 1 on first hit and 2 on second hit
    for (let i = 0; i < 8; i++) m.tick(0.05);
    m.enemies = [enemy({ id: 803, kind: 'tank', lane: ZG_RULES.centerCol, y: m.playerY + 0.05, touchCost: 1.5, state: 'chase' })];
    m.tick(0.02);
    assert.equal(m.unitCount, 3);
    assert.equal(m.damageRemainder, 0.5);

    for (let i = 0; i < 8; i++) m.tick(0.05);
    m.enemies = [enemy({ id: 804, kind: 'tank', lane: ZG_RULES.centerCol, y: m.playerY + 0.05, touchCost: 1.5, state: 'chase' })];
    m.tick(0.02);
    assert.equal(m.unitCount, 1);
    assert.equal(m.damageRemainder, 0);
});

test('hit SFX fires on non-lethal hits, sparks wait for bolt arrival, and kills trigger backward fall + voxel collapse', () => {
    const { evalShotPhase } = require('../assets/scripts/core/ZombieGateModel.ts');
    const { AudioFeedback } = require('../assets/scripts/platform/AudioFeedback.ts');

    // 1. Unified hit SFX on non-lethal enemy hit + delayed impact spark after bolt travelTime
    const mHit = play();
    mHit.gates = [];
    mHit.weaponCrates = [];
    mHit.unitCount = 2;
    mHit.weaponTier = 0;
    mHit.playerCol = 1;
    mHit.playerY = 0;
    mHit.enemies = [enemy({ id: 901, kind: 'tank', lane: 1, displayLane: 1, y: 4.5, hp: 10, maxHp: 10 })];
    mHit.fireCooldown = 0;
    mHit.tick(0.01);

    const hitSfx = mHit.drainSfxEvents();
    const hitTypes = hitSfx.map(e => e.type);
    assert.ok(hitTypes.includes('shot'), 'should emit shot sfx');
    assert.ok(hitTypes.includes('hit'), 'should emit unified hit sfx on non-lethal monster hit');
    assert.equal(hitTypes.filter(t => t === 'hit').length, 1, 'hit sfx should deduplicate within one volley tick');
    const audio = new AudioFeedback();
    audio.unlock();
    audio.consume(hitSfx);

    assert.ok(mHit.shots.length >= 1);
    const shot = mHit.shots[0];
    assert.ok(shot.travelTime > 0 && shot.travelTime < shot.maxLife, `invalid travelTime=${shot.travelTime}/${shot.maxLife}`);
    const phase0 = evalShotPhase(shot);
    assert.equal(phase0.phase, 'travel', 'bolt should start in travel phase without premature spark');
    assert.equal(phase0.sparkProgress, 0);
    // 2D presentation also omits spark while bolt is flying
    const cmdsFlying = composeZombieGate(mHit, null);
    assert.equal(cmdsFlying.some(c => c.id === `spark-${shot.id}`), false);

    // Advance past bolt travelTime in <=0.05s ticks -> enters impact phase and bursts spark
    mHit.fireCooldown = 99;
    let stepped = 0;
    while (stepped < shot.travelTime + 0.015) {
        const dt = Math.min(0.03, shot.travelTime + 0.015 - stepped);
        mHit.tick(dt);
        stepped += dt;
    }
    const phase1 = evalShotPhase(shot);
    assert.equal(phase1.phase, 'impact', 'spark should burst only after bolt arrives');
    assert.ok(phase1.sparkProgress > 0 && phase1.sparkProgress < 1);
    const cmdsImpact = composeZombieGate(mHit, null);
    assert.equal(cmdsImpact.some(c => c.id === `spark-${shot.id}`), true);

    // 2. Monster kill spawns backward-falling corpse with random angle and collapses into 3D voxel debris
    const mKill = play();
    mKill.gates = [];
    mKill.weaponCrates = [];
    mKill.unitCount = 3;
    mKill.weaponTier = 0;
    mKill.playerCol = 1;
    mKill.playerY = 0;
    mKill.enemies = [
        enemy({ id: 902, kind: 'normal', lane: 1, displayLane: 1, y: 2.5, hp: 1, maxHp: 1 }),
        enemy({ id: 903, kind: 'tank', lane: 1, displayLane: 1, y: 3.0, hp: 1, maxHp: 6 }),
    ];
    mKill.fireCooldown = 0;
    mKill.tick(0.02);

    assert.equal(mKill.enemies.length, 0, 'killed monsters should be removed from live combat enemies');
    assert.equal(mKill.deadEnemies.length, 2, 'killed monsters should spawn backward-falling death fx');
    for (const d of mKill.deadEnemies) {
        assert.ok(d.vy > 0, `expected backward knockback vy > 0, got ${d.vy}`);
        assert.ok(d.fallAngleDeg >= -42 && d.fallAngleDeg <= 42, `fallAngleDeg out of backward range: ${d.fallAngleDeg}`);
        assert.equal(d.collapsed, false, 'should not have collapsed before hitting ground');
    }
    const initialDebris = mKill.voxelDebris.length;
    assert.ok(initialDebris >= 6, `expected initial flying voxel chips, got ${initialDebris}`);

    // Step forward until the corpses fall onto the ground and trigger voxel collapse
    mKill.fireCooldown = 99;
    const yBefore = mKill.deadEnemies[0].y;
    for (let i = 0; i < 8; i++) mKill.tick(0.05); // 0.40s -> past 48% collapse point for normal (0.58s * 0.48 = 0.278s)
    assert.ok(mKill.deadEnemies.some(d => d.y > yBefore), 'falling corpse should slide backward (+y)');
    assert.ok(mKill.deadEnemies.some(d => d.collapsed), 'corpse should trigger voxel collapse on ground slam');
    assert.ok(mKill.voxelDebris.length > initialDebris, `expected collapse voxel debris (${mKill.voxelDebris.length} > ${initialDebris})`);

    // Step until all corpses and debris settle and decay cleanly
    for (let i = 0; i < 40; i++) mKill.tick(0.05);
    assert.equal(mKill.deadEnemies.length, 0, 'deadEnemies should decay to 0');
    assert.equal(mKill.voxelDebris.length, 0, 'voxelDebris should decay to 0');
});

test('R1/R2/R3 tuning: faster speed, deeper negative-gate pressure, extended range & HP across stages', () => {
    const {
        BATTLE_CONFIG, ENEMY_DEFS, GATE_DEFS, forwardSpeedAt, computeCombatLength, enemyHpAt,
    } = require('../assets/scripts/core/ZombieGateConfig.ts');
    const { generateGateRows, evaluateGatePlan } = require('../assets/scripts/core/ZombieGateLevel.ts');
    const {
        createDefaultMetaSave, buildRunConfigFromMeta, computeMetaOverview, getStageDef,
    } = require('../assets/scripts/meta/index.ts');

    // R1: forward speed & synced combatLength clearly exceed pre-tuning baseline (1.70 -> 2.85)
    assert.ok(BATTLE_CONFIG.pacing.forwardSpeed > 1.70, 'forwardSpeed should exceed 1.70 baseline');
    assert.ok(BATTLE_CONFIG.pacing.maxForwardSpeed > 2.85, 'maxForwardSpeed should exceed 2.85 baseline');
    assert.equal(
        BATTLE_CONFIG.pacing.defaultCombatLength,
        computeCombatLength(BATTLE_CONFIG.pacing.defaultDuration),
    );
    assert.equal(BATTLE_CONFIG.enemies.combatLength, BATTLE_CONFIG.pacing.defaultCombatLength);
    assert.ok(forwardSpeedAt(0) > 2.1 && forwardSpeedAt(1) > 3.4);

    // Measure distance traversed in 10s on Stage 1, Stage 3, Stage 5 vs old avg speed
    for (const stageId of [1, 3, 5]) {
        const save = { ...createDefaultMetaSave(), selectedStage: stageId, highestClearedStage: stageId };
        const cfg = buildRunConfigFromMeta(save, null);
        const mRun = new ZombieGateModel();
        mRun.start(cfg.stage, { skipIntro: true, runMods: cfg.runMods });
        mRun.enemies = [];
        mRun.gates = [];
        mRun.weaponCrates = [];
        for (let i = 0; i < 200; i++) mRun.tick(0.05); // 10s
        assert.ok(mRun.playerY > 22.0, `Stage ${stageId} 10s distance ${mRun.playerY} should clearly exceed baseline (~17.8)`);
    }

    // R3: single-source fireRange synced with MetaLogic, moderate monster HP increase, longer T_shoot
    assert.ok(BATTLE_CONFIG.combat.fireRange > 6.0);
    assert.equal(ZG_RULES.fireRange, BATTLE_CONFIG.combat.fireRange);
    const defaultOv = computeMetaOverview(createDefaultMetaSave());
    assert.ok(
        Math.abs(defaultOv.fireRange - (BATTLE_CONFIG.combat.fireRange + 0.6)) < 1e-6,
        `MetaOverview fireRange=${defaultOv.fireRange} must derive from BATTLE_CONFIG.combat.fireRange=${BATTLE_CONFIG.combat.fireRange}`,
    );
    assert.ok(ENEMY_DEFS.tank.hp > 6 && ENEMY_DEFS.rusher.hp > 3 && ENEMY_DEFS.spitter.hp > 3 && ENEMY_DEFS.elite.hp > 26);
    assert.ok(enemyHpAt('tank', 0.9, 1) > 14);
    assert.ok(ENEMY_DEFS.spitter.aggroRange > ZG_RULES.fireRange);

    const tShootStart = ZG_RULES.fireRange / forwardSpeedAt(0);
    const tShootMid = ZG_RULES.fireRange / forwardSpeedAt(0.5);
    const tShootEnd = ZG_RULES.fireRange / forwardSpeedAt(1);
    assert.ok(tShootStart > 6.0 / 1.70, `early T_shoot ${tShootStart.toFixed(2)}s > baseline 3.53s`);
    assert.ok(tShootMid > 6.0 / 2.275, `mid T_shoot ${tShootMid.toFixed(2)}s > baseline 2.64s`);
    assert.ok(tShootEnd > 6.0 / 2.85, `late T_shoot ${tShootEnd.toFixed(2)}s > baseline 2.11s`);

    // R3 simulation: extended 9.5-row fireRange lets early focus fire turn a mid-game -2 gate positive,
    // whereas the old 6.0-row range at the new speed cannot finish converting it in time.
    const simGateConvert = (rangeOverride) => {
        const m = new ZombieGateModel();
        m.start(1, { skipIntro: true, runMods: { fireRangeBonus: rangeOverride - ZG_RULES.fireRange } });
        m.enemies = [];
        m.weaponCrates = [];
        m.unitCount = 3;
        m.weaponTier = 0;
        m.elapsed = m.duration * 0.5; // mid-match speed (3.00 rows/s)
        m.playerCol = 1;
        m.playerY = 70;
        m.fireCooldown = 0;
        m.gates = [gate({
            id: 950, row: 82, lane: 1, side: 'left', defId: 'sub2',
            charge: 0, chargeStep: BATTLE_CONFIG.gates.shootable.hitsPerStep, upgrades: 0, shootable: true,
        })];
        while (!m.gates[0].resolved && m.phase === 'playing') m.tick(0.05);
        return { good: m.gates[0].good, kind: m.gates[0].kind, value: m.gates[0].value, units: m.unitCount };
    };
    const oldRangeRes = simGateConvert(6.0);
    const newRangeRes = simGateConvert(BATTLE_CONFIG.combat.fireRange);
    assert.equal(oldRangeRes.good, false, '6.0 range cannot convert mid-game sub2 in time');
    assert.equal(newRangeRes.good, true, 'extended R3 fireRange converts sub2 to +1 before crossing');
    assert.ok(newRangeRes.units > oldRangeRes.units);

    // R2: deeper negative gates exist across all applicable stages & bad routes produce net-negative loss
    assert.ok(GATE_DEFS.sub4 && GATE_DEFS.sub4.value === 4 && !GATE_DEFS.sub4.good);
    assert.ok(GATE_DEFS.sub20 && GATE_DEFS.sub20.value === 20 && !GATE_DEFS.sub20.good);
    assert.ok(GATE_DEFS.div6 && GATE_DEFS.div6.value === 6 && !GATE_DEFS.div6.good);
    for (const stageId of [1, 2, 3, 5]) {
        const stageDef = getStageDef(stageId);
        const rows = generateGateRows({ difficulty: stageDef.baseDifficulty, startUnits: 1 });
        const plan = evaluateGatePlan(rows, 1);
        assert.ok(plan.minUnits >= 1, `Stage ${stageId} optimal path must stay alive`);
        assert.ok(plan.doubleBad >= 3, `Stage ${stageId} should have >=3 double-negative forced-choice rows`);
        const allDefs = rows.flatMap(r => [r.left, r.right]);
        assert.ok(
            allDefs.some(id => id === 'sub6' || id === 'sub8' || id === 'sub10' || id === 'sub12' || id === 'sub20'),
            `Stage ${stageId} should include strong negative gates`,
        );
    }

    const { upgradeMetaTalent, unlockMetaWeapon, upgradeMetaWeapon, upgradeMetaHero, TALENT_DEFS } = require('../assets/scripts/meta/index.ts');
    const makeTierSave = (stageId, metaTier) => {
        let s = { ...createDefaultMetaSave(), rice: 99999, visaCores: 999, selectedStage: stageId, highestClearedStage: stageId };
        if (metaTier === 'fresh') return s;
        const lv = metaTier === 'early' ? 1 : 3;
        for (const t of TALENT_DEFS) {
            for (let i = 0; i < Math.min(lv, t.maxLevel); i++) s = upgradeMetaTalent(s, t.id).save;
        }
        if (metaTier === 'mid') {
            s = unlockMetaWeapon(s, 'hangbao').save;
            for (let i = 1; i < lv; i++) s = upgradeMetaWeapon(s, 'hangbao').save;
        }
        for (let i = 1; i < lv; i++) s = upgradeMetaHero(s, 'fish').save;
        return s;
    };

    const runPolicy = (stageId, policy, metaTier = 'fresh') => {
        const m = new ZombieGateModel();
        const cfg = buildRunConfigFromMeta(makeTierSave(stageId, metaTier), null);
        m.start(cfg.stage, { skipIntro: true, runMods: cfg.runMods });
        let netNegCrossings = 0;
        let rowIdx = 0;
        const resolved = new Set();
        const gateDelta = (g) => {
            if (g.kind === 'add') return g.value;
            if (g.kind === 'sub') return -Math.min(m.unitCount, g.value);
            if (g.kind === 'mul') return m.unitCount * (g.value - 1);
            return Math.floor(m.unitCount / Math.max(1, g.value)) - m.unitCount;
        };
        for (let step = 0; step < 3000 && m.phase === 'playing'; step++) {
            const pending = m.gates.filter(g => !g.resolved).sort((a, b) => a.row - b.row);
            if (pending.length > 0) {
                const row = pending[0].row;
                const rowGates = pending.filter(g => Math.abs(g.row - row) < 1e-6);
                if (policy === 'optimal') {
                    let bestLane = 1;
                    let bestScore = -1e9;
                    for (const l of [0, 1, 2]) {
                        const g = rowGates.find(x => x.lane === l);
                        let sc = 0;
                        if (g) {
                            sc = gateDelta(g);
                        } else {
                            const blocker = m.enemies.find(e => e.lane === l && e.kind === 'guardian' && Math.abs(e.y - row) < 1.5);
                            sc = blocker ? -(blocker.touchCost ?? 10) : 0;
                        }
                        if (sc > bestScore) { bestScore = sc; bestLane = l; }
                    }
                    m.setLane(bestLane);
                } else if (policy === 'bad_mid_late') {
                    // Survive row 0 cleanly, then pick the worst gate on rows 1..7 while still shooting
                    const pickBest = rowIdx === 0;
                    let chosen = rowGates[0].lane;
                    let bestScore = pickBest ? -1e9 : 1e9;
                    for (const g of rowGates) {
                        const sc = gateDelta(g);
                        if ((pickBest && sc > bestScore) || (!pickBest && sc < bestScore)) {
                            bestScore = sc;
                            chosen = g.lane;
                        }
                    }
                    m.setLane(chosen);
                }
            }
            const uBefore = m.unitCount;
            m.tick(0.05);
            let crossed = false;
            for (const g of m.gates) {
                if (g.resolved && !resolved.has(g.id)) {
                    resolved.add(g.id);
                    crossed = true;
                    if (g.lane === m.playerCol && m.unitCount < uBefore) netNegCrossings++;
                }
            }
            if (crossed) rowIdx++;
        }
        return { phase: m.phase, units: m.unitCount, netNegCrossings };
    };

    for (const [stageId, metaTier] of [[1, 'fresh'], [2, 'early'], [5, 'mid']]) {
        const opt = runPolicy(stageId, 'optimal', metaTier);
        const bad = runPolicy(stageId, 'bad_mid_late', metaTier);
        assert.equal(opt.phase, 'won', `stage=${stageId} tier=${metaTier} optimal should win`);
        assert.ok(opt.units >= 12, `stage=${stageId} tier=${metaTier} optimal units=${opt.units}`);
        assert.ok(bad.netNegCrossings >= 1, `stage=${stageId} tier=${metaTier} bad route must trigger net-negative gate loss`);
        assert.equal(bad.phase, 'lost', `stage=${stageId} tier=${metaTier} bad route should lose under penalty pressure`);
    }
});

test('preferOppositeGoodGate stays scale-invariant on long stages (duration >= 94s through 120s)', () => {
    const { BATTLE_CONFIG, computeCombatLength, resolveGateDef } = require('../assets/scripts/core/ZombieGateConfig.ts');
    const { generateGateRows, generateWeaponCrateRows } = require('../assets/scripts/core/ZombieGateLevel.ts');
    const {
        createDefaultMetaSave, buildRunConfigFromMeta, getStageDef, getStageSeed,
    } = require('../assets/scripts/meta/index.ts');

    // Verify all Stages 1..30 (covering duration 64s..116s, including >=94s stages 15, 19, 20, 23..30)
    // and explicit max duration 120s keep Crate 3 out of Gate 6's good lane.
    const checks = Array.from({ length: 30 }, (_, i) => {
        const st = i + 1;
        const def = getStageDef(st);
        return {
            label: `Stage ${st} (${def.duration}s)`,
            difficulty: def.baseDifficulty,
            combatLength: computeCombatLength(def.duration),
            seed: getStageSeed(st).gateSeed,
        };
    });
    checks.push({
        label: 'Max duration 120s',
        difficulty: 2.0,
        combatLength: computeCombatLength(120),
        seed: getStageSeed(20).gateSeed,
    });

    for (const item of checks) {
        const gateRows = generateGateRows({
            difficulty: item.difficulty,
            combatLength: item.combatLength,
            seed: item.seed,
            startUnits: 1,
        });
        const crateRows = generateWeaponCrateRows({ combatLength: item.combatLength, gateRows });
        const g6 = gateRows[6];
        const c3 = crateRows[3];
        const leftGood = resolveGateDef(g6.left).good;
        const rightGood = resolveGateDef(g6.right).good;
        const goodLane = leftGood ? g6.lanes[0] : (rightGood ? g6.lanes[1] : -1);
        if (goodLane >= 0) {
            assert.notEqual(
                c3.lane,
                goodLane,
                `${item.label}: Crate 3 (row=${c3.row}) must not collide with Gate 6 good lane ${goodLane}`,
            );
        }
    }

    // Verify live ZombieGateModel placement on long stages (15, 20, 28) avoids Crate 3 / Gate 6 good-lane collision.
    for (const stageId of [15, 20, 28]) {
        const save = { ...createDefaultMetaSave(), selectedStage: stageId, highestClearedStage: stageId };
        const cfg = buildRunConfigFromMeta(save, null);
        const m = new ZombieGateModel();
        m.start(cfg.stage, { skipIntro: true, runMods: cfg.runMods });
        const c3 = m.weaponCrates[3];
        const nearestGateRow = m.gates
            .slice()
            .sort((a, b) => Math.abs(a.row - c3.y) - Math.abs(b.row - c3.y))[0].row;
        const goodGatesAtNearest = m.gates.filter(g => Math.abs(g.row - nearestGateRow) < 1e-6 && g.good);
        for (const goodGate of goodGatesAtNearest) {
            assert.notEqual(
                c3.lane,
                goodGate.lane,
                `Stage ${stageId} runtime Crate 3 lane ${c3.lane} should oppose good gate lane ${goodGate.lane}`,
            );
        }
    }

    // Boundary check: gates further than 10% of combatLength must not override default crate lane.
    const distantLength = 200;
    const distantGateRows = [
        { row: Math.round((BATTLE_CONFIG.weaponCrates[3].progress - 0.12) * distantLength * 10) / 10, left: 'add1', right: 'sub2', lanes: [2, 0] },
    ];
    const distantCrates = generateWeaponCrateRows({ combatLength: distantLength, gateRows: distantGateRows });
    assert.equal(distantCrates[3].lane, BATTLE_CONFIG.weaponCrates[3].lane);
});

test('R1: strong negative gates (-20 / ÷6 anchors) and 3-lane forced-choice rows cover early-to-late with zero empty lanes', () => {
    const { BATTLE_CONFIG, ENEMY_DEFS, GATE_DEFS, computeCombatLength } = require('../assets/scripts/core/ZombieGateConfig.ts');
    const { generateGateRows, LEVEL_LEAD_IN } = require('../assets/scripts/core/ZombieGateLevel.ts');
    const { createDefaultMetaSave, buildRunConfigFromMeta, getStageDef } = require('../assets/scripts/meta/index.ts');

    // 1. High-penalty gate catalog includes -20 and ÷6 anchors plus tiered intermediates
    assert.equal(GATE_DEFS.sub20.kind, 'sub');
    assert.equal(GATE_DEFS.sub20.value, 20);
    assert.equal(GATE_DEFS.sub20.good, false);
    assert.equal(GATE_DEFS.div6.kind, 'div');
    assert.equal(GATE_DEFS.div6.value, 6);
    assert.equal(GATE_DEFS.div6.good, false);
    assert.ok(GATE_DEFS.sub6 && GATE_DEFS.sub10 && GATE_DEFS.sub12 && GATE_DEFS.div3 && GATE_DEFS.div4 && GATE_DEFS.div5);

    // 2. Guardian enemy is strictly lane-locked (contact_hold) with high HP & threat
    assert.equal(ENEMY_DEFS.guardian.attackMode, 'contact_hold');
    assert.ok(ENEMY_DEFS.guardian.hp >= 150);
    assert.ok(ENEMY_DEFS.guardian.attackPower >= 8);

    // 3. Across Stages 1..10, forced-choice rows appear in early (<0.32), mid (0.35..0.65), and late (>0.75)
    //    and have ZERO empty lanes: 2 non-shootable penalty gates + 1 lane-locked guardian in the 3rd lane.
    for (const stageId of [1, 2, 3, 5, 10]) {
        const def = getStageDef(stageId);
        const combatLength = computeCombatLength(def.duration);
        const rows = generateGateRows({ difficulty: def.baseDifficulty, combatLength, startUnits: 1 });
        const forced = rows.filter(r => Boolean(r.blocker));
        assert.ok(forced.length >= 3, `Stage ${stageId} expected >=3 forced-choice rows, got ${forced.length}`);

        const progs = forced.map(r => r.row / combatLength);
        assert.ok(progs.some(p => p < 0.32), `Stage ${stageId} missing early forced-choice row: ${progs}`);
        assert.ok(progs.some(p => p >= 0.35 && p <= 0.65), `Stage ${stageId} missing mid forced-choice row: ${progs}`);
        assert.ok(progs.some(p => p > 0.75), `Stage ${stageId} missing late forced-choice row: ${progs}`);

        const save = { ...createDefaultMetaSave(), selectedStage: stageId, highestClearedStage: stageId };
        const cfg = buildRunConfigFromMeta(save, null);
        const m = new ZombieGateModel();
        m.start(cfg.stage, { skipIntro: true, runMods: cfg.runMods });

        for (const r of forced) {
            const worldRow = r.row + LEVEL_LEAD_IN;
            const rowGates = m.gates.filter(g => Math.abs(g.row - worldRow) < 1e-6);
            assert.equal(rowGates.length, 2, `Stage ${stageId} forced row ${worldRow} must have 2 gates`);
            assert.ok(rowGates.every(g => !g.good && g.shootable === false), 'forced-choice gates must be non-shootable penalties');
            const missingLane = [0, 1, 2].find(l => rowGates.every(g => g.lane !== l));
            assert.notEqual(missingLane, undefined);
            const guard = m.enemies.find(e => e.kind === 'guardian' && e.lane === missingLane && Math.abs(e.y - worldRow) < 1e-6);
            assert.ok(guard, `Stage ${stageId} forced row ${worldRow} missing guardian in lane ${missingLane}`);
            assert.equal(guard.attackMode, 'contact_hold');
        }
    }

    // 4. Shootable div > 2 steps down gradually (÷6 -> ÷4 -> ÷2 -> −3), never jumping to −3 in one step
    const mDiv = play();
    mDiv.enemies = [];
    mDiv.weaponCrates = [];
    mDiv.unitCount = 4;
    mDiv.playerCol = 1;
    mDiv.playerY = 0;
    const gDiv6 = gate({
        id: 1201, row: 5, lane: 1, side: 'left', defId: 'div6',
        charge: 0, chargeStep: 6, upgrades: 0, shootable: true,
    });
    mDiv.gates = [gDiv6];
    for (let i = 0; i < 3; i++) { mDiv.fireCooldown = 0; mDiv.tick(0.02); }
    assert.equal(gDiv6.kind, 'div');
    assert.equal(gDiv6.value, 4, 'first upgrade should step ÷6 down to ÷4');
    for (let i = 0; i < 3; i++) { mDiv.fireCooldown = 0; mDiv.tick(0.02); }
    assert.equal(gDiv6.kind, 'div');
    assert.equal(gDiv6.value, 2, 'second upgrade should step ÷4 down to ÷2');
});

test('R1 DPS/Sim: lane-3 guardian stays lane-locked, survives pre-contact firepower, and blocks lossless bypass across all 3 lanes', () => {
    const { enemyHpAt } = require('../assets/scripts/core/ZombieGateConfig.ts');
    const {
        createDefaultMetaSave, buildRunConfigFromMeta, upgradeMetaTalent,
        unlockMetaWeapon, upgradeMetaWeapon, unlockMetaHero, selectMetaHero, upgradeMetaHero, TALENT_DEFS,
    } = require('../assets/scripts/meta/index.ts');

    const makeSave = (stageId, lv, weaponId = 'bushaoxin', heroId = 'fish') => {
        let s = { ...createDefaultMetaSave(), rice: 99999, visaCores: 999, selectedStage: stageId, highestClearedStage: stageId };
        if (heroId !== 'fish') {
            s = unlockMetaHero(s, heroId).save;
            s = selectMetaHero(s, heroId).save;
        }
        if (lv > 0) {
            for (const t of TALENT_DEFS) {
                for (let i = 0; i < Math.min(lv, t.maxLevel); i++) s = upgradeMetaTalent(s, t.id).save;
            }
            if (weaponId !== 'bushaoxin') s = unlockMetaWeapon(s, weaponId).save;
            for (let i = 1; i < lv; i++) s = upgradeMetaWeapon(s, weaponId).save;
            for (let i = 1; i < lv; i++) s = upgradeMetaHero(s, heroId).save;
        }
        return s;
    };

    // 1. Standard/on-tier firepower (and mid-tier cat with cat_prism active) cannot kill the guardian before contact at early (0.26), mid (0.50), or late (0.88)
    for (const [stageId, lv, wId, withFocus] of [
        [1, 0, 'bushaoxin', false],
        [1, 3, 'hangbao', false],
        [1, 3, 'hangbao', true],
        [2, 1, 'bushaoxin', false],
        [2, 3, 'hangbao', true],
        [5, 3, 'hangbao', true],
        [5, 5, 'dajieguo', false],
        [10, 3, 'hangbao', true],
        [10, 5, 'dajieguo', false],
    ]) {
        const cfg = buildRunConfigFromMeta(makeSave(stageId, lv, wId, withFocus ? 'cat' : 'fish'), null);
        for (const [p, units, wTier] of [[0.26, 10, 1], [0.50, 18, 1], [0.88, 30, 2]]) {
            const m = new ZombieGateModel();
            m.start(cfg.stage, { skipIntro: true, runMods: cfg.runMods });
            const hp0 = enemyHpAt('guardian', p, cfg.runMods.difficulty, cfg.runMods.stageHpMul);
            m.gates = [];
            m.weaponCrates = [];
            m.unitCount = units;
            m.weaponTier = wTier;
            m.elapsed = m.duration * p;
            m.playerY = 0;
            m.playerCol = 1;
            m.displayCol = 1;
            m.fireCooldown = 0;
            if (withFocus) assert.equal(m.triggerSkill('cat_prism'), true);
            m.enemies = [enemy({
                id: 1301, kind: 'guardian', attackMode: 'contact_hold', lane: 1, displayLane: 1,
                y: 12, hp: hp0, maxHp: hp0, touchCost: 10, attackPower: 10, speed: 0, state: 'idle',
            })];
            let lastHp = hp0;
            for (let step = 0; step < 300 && m.phase === 'playing' && m.enemies.length > 0; step++) {
                lastHp = m.enemies[0].hp;
                m.tick(0.05);
            }
            assert.ok(lastHp > 0, `Stage ${stageId} lv=${lv} focus=${withFocus} p=${p} guardian must survive pre-contact`);
            assert.ok(m.unitCount < units || m.phase === 'lost', `Stage ${stageId} lv=${lv} focus=${withFocus} p=${p} guardian contact must inflict casualties`);
        }
    }

    // 2. Lane-lock + no lossless bypass (including shield & hitGraceTimer checks) on a forced-choice row
    for (const chosenLane of [0, 1, 2]) {
        const m = new ZombieGateModel();
        m.start(1, { skipIntro: true });
        m.enemies = [];
        m.weaponCrates = [];
        m.unitCount = 24;
        m.weaponTier = 1;
        m.gates = [
            gate({ id: 1401, row: 8, lane: 0, side: 'left', defId: 'sub20', shootable: false }),
            gate({ id: 1402, row: 8, lane: 1, side: 'right', defId: 'div6', shootable: false }),
        ];
        m.enemies = [enemy({
            id: 1403, kind: 'guardian', attackMode: 'contact_hold', lane: 2, displayLane: 2,
            y: 8, hp: 1800, maxHp: 1800, touchCost: 16, attackPower: 16, speed: 0, state: 'idle',
        })];
        m.playerCol = chosenLane;
        m.displayCol = chosenLane;
        m.playerY = 0;
        for (let step = 0; step < 120 && m.playerY < 8.5 && m.phase === 'playing'; step++) {
            m.tick(0.05);
        }
        assert.ok(m.unitCount <= 8, `Choosing lane ${chosenLane} on forced-choice row must incur heavy loss (left ${m.unitCount}/24)`);
        if (chosenLane !== 2) {
            assert.equal(m.enemies.some(e => e.id === 1403), false, 'row guardian cleared once player commits to gate lane');
        }
    }

    // 3. Symmetrical single-penalty commitment across [row - 0.25, row + 0.05] lane-switch sweep in both directions
    for (const [startLane, endLane] of [[2, 0], [2, 1], [0, 2], [1, 2]]) {
        for (let offset = -0.25; offset <= 0.051; offset += 0.025) {
            const row = 12.0;
            const switchY = row + offset;
            const m = new ZombieGateModel();
            m.start(1, { skipIntro: true });
            m.weaponCrates = [];
            m.unitCount = 30;
            m.fireCooldown = 99;
            m.gates = [
                gate({ id: 1411, row, lane: 0, side: 'left', defId: 'sub20', shootable: false }),
                gate({ id: 1412, row, lane: 1, side: 'right', defId: 'div6', shootable: false }),
            ];
            m.enemies = [enemy({
                id: 1413, kind: 'guardian', attackMode: 'contact_hold', lane: 2, displayLane: 2,
                y: row, hp: 1800, maxHp: 1800, touchCost: 16, attackPower: 16, speed: 0, state: 'idle',
            })];
            m.playerCol = startLane;
            m.displayCol = startLane;
            m.playerY = 11.0;
            let switched = false;
            for (let step = 0; step < 80 && m.playerY < row + 0.6 && m.phase === 'playing'; step++) {
                if (!switched && m.playerY >= switchY) {
                    m.setLane(endLane);
                    switched = true;
                }
                m.tick(0.02);
            }
            const lost = 30 - m.unitCount;
            assert.ok(
                lost === 16 || lost === 20 || lost === 25,
                `switch ${startLane}->${endLane} at offset=${offset.toFixed(3)} must incur exactly one penalty (16, 20, or 25), got lost=${lost}`,
            );
            assert.equal(m.gates.every(g => g.resolved), true, 'all gates in forced-choice row must resolve');
            assert.equal(m.enemies.some(e => e.id === 1413), false, 'row guardian must be cleared after single commitment');
        }
    }

    // Guardian ignores hitGraceTimer and cannot be 0-cost deleted by either Shield hero (axe_berserk / cat_phase)
    for (const [heroId, skillId] of [['axe', 'axe_berserk'], ['cat', 'cat_phase']]) {
        const mShield = new ZombieGateModel();
        mShield.start(1, { skipIntro: true, runMods: { heroId } });
        mShield.gates = [];
        mShield.weaponCrates = [];
        mShield.fireCooldown = 99;
        mShield.unitCount = 20;
        mShield.hitGraceTimer = 0.25;
        assert.equal(mShield.triggerSkill(skillId), true);
        mShield.enemies = [enemy({
            id: 1404, kind: 'guardian', attackMode: 'contact_hold', lane: mShield.playerCol, displayLane: mShield.playerCol,
            y: mShield.playerY + 0.05, hp: 500, maxHp: 500, touchCost: 14, attackPower: 14, speed: 0, state: 'chase',
        })];
        mShield.tick(0.02);
        assert.ok(mShield.unitCount < 20, `${skillId} should mitigate but never turn guardian into a 0-cost deletion`);
        assert.equal(mShield.shieldTimer, 0, `${skillId} guardian impact should shatter active shield`);
    }
});

test('R2: static-only monster HP scaling grows strongly in-run and strictly across stages/chapters without reading unitCount', () => {
    const { BATTLE_CONFIG, enemyHpAt, stageHpMultiplier } = require('../assets/scripts/core/ZombieGateConfig.ts');
    const { getStageDef } = require('../assets/scripts/meta/index.ts');

    // 1. In-run HP curve beats prior 2.85x baseline while preserving opening playability
    assert.ok(BATTLE_CONFIG.enemies.hpScaleEnd >= 5.0, `expected hpScaleEnd >= 5.0, got ${BATTLE_CONFIG.enemies.hpScaleEnd}`);
    assert.equal(enemyHpAt('normal', 0.05, 1, 1), 1);
    const earlyTank = enemyHpAt('tank', 0.05, 1, 1);
    const midTank = enemyHpAt('tank', 0.50, 1, 1);
    const lateTank = enemyHpAt('tank', 0.95, 1, 1);
    assert.ok(midTank > earlyTank * 2.0, `midTank ${midTank} vs earlyTank ${earlyTank}`);
    assert.ok(lateTank >= earlyTank * 4.5, `lateTank ${lateTank} vs earlyTank ${earlyTank} should greatly exceed 2.85x baseline`);

    // 2. Strictly static: unitCount=1 vs unitCount=40 produce 100% identical enemy HPs
    const m1 = new ZombieGateModel();
    m1.start(3, { skipIntro: true, runMods: { initialUnits: 1, maxUnits: 40 } });
    const m40 = new ZombieGateModel();
    m40.start(3, { skipIntro: true, runMods: { initialUnits: 40, maxUnits: 40 } });
    assert.deepEqual(
        m1.enemies.map(e => [e.kind, e.maxHp]),
        m40.enemies.map(e => [e.kind, e.maxHp]),
        'Enemy HP must never depend on player unitCount',
    );

    // 3. Cross-stage & cross-chapter monotonicity (Stages 1..20 across Chapters 1..4)
    let prevStageMul = 0;
    let prevTankMid = 0;
    let prevGuardianLate = 0;
    for (const st of [1, 2, 3, 4, 5, 6, 8, 10, 11, 15, 20]) {
        const def = getStageDef(st);
        assert.equal(def.stageHpMul, stageHpMultiplier(st));
        assert.ok(def.stageHpMul > prevStageMul, `Stage ${st} stageHpMul=${def.stageHpMul} must exceed ${prevStageMul}`);
        const tankMid = enemyHpAt('tank', 0.50, def.baseDifficulty, def.stageHpMul);
        const guardianLate = enemyHpAt('guardian', 0.88, def.baseDifficulty, def.stageHpMul);
        assert.ok(tankMid > prevTankMid, `Stage ${st} tank@0.5=${tankMid} must exceed ${prevTankMid}`);
        assert.ok(guardianLate > prevGuardianLate, `Stage ${st} guardian@0.88=${guardianLate} must exceed ${prevGuardianLate}`);
        prevStageMul = def.stageHpMul;
        prevTankMid = tankMid;
        prevGuardianLate = guardianLate;
    }
});

test('R2 Combat Sim: optimal early gate path preserves mid/late attrition and prevents 0-damage steamrolling across stages', () => {
    const {
        createDefaultMetaSave, buildRunConfigFromMeta, upgradeMetaTalent,
        unlockMetaWeapon, upgradeMetaWeapon, unlockMetaHero, selectMetaHero, upgradeMetaHero, TALENT_DEFS,
    } = require('../assets/scripts/meta/index.ts');

    const makeSave = (stageId, lv, weaponId = 'bushaoxin', heroId = 'fish') => {
        let s = { ...createDefaultMetaSave(), rice: 99999, visaCores: 999, selectedStage: stageId, highestClearedStage: stageId };
        if (heroId !== 'fish') {
            s = unlockMetaHero(s, heroId).save;
            s = selectMetaHero(s, heroId).save;
        }
        if (lv > 0) {
            for (const t of TALENT_DEFS) {
                for (let i = 0; i < Math.min(lv, t.maxLevel); i++) s = upgradeMetaTalent(s, t.id).save;
            }
            if (weaponId !== 'bushaoxin') s = unlockMetaWeapon(s, weaponId).save;
            for (let i = 1; i < lv; i++) s = upgradeMetaWeapon(s, weaponId).save;
            for (let i = 1; i < lv; i++) s = upgradeMetaHero(s, heroId).save;
        }
        return s;
    };

    const simOptimalRun = (stageId, lv, weaponId = 'bushaoxin', useSkills = false, avoidGuardian = false, heroId = 'fish') => {
        const cfg = buildRunConfigFromMeta(makeSave(stageId, lv, weaponId, heroId), null);
        const m = new ZombieGateModel();
        m.start(cfg.stage, { skipIntro: true, runMods: cfg.runMods });
        const resolved = new Set();
        let gateLoss = 0;
        let guardianLoss = 0;
        let regularWaveLoss = 0;
        let midLateRegularWaveLoss = 0;
        let guardKilledPreContact = 0;
        for (let step = 0; step < 3000 && m.phase === 'playing'; step++) {
            const c = m.weaponCrates.find(x => !x.claimed && x.y > m.playerY && x.y - m.playerY < 6.5 && x.tier > m.weaponTier);
            let targetLane = c ? c.lane : null;
            const pending = m.gates.filter(g => !g.resolved).sort((a, b) => a.row - b.row);
            if (pending.length > 0 && (pending[0].row - m.playerY < 2.2 || targetLane === null)) {
                const row = pending[0].row;
                const rowGates = pending.filter(g => Math.abs(g.row - row) < 1e-6);
                let bestLane = 1;
                let bestScore = -1e9;
                for (const l of [0, 1, 2]) {
                    const g = rowGates.find(x => x.lane === l);
                    let sc = 0;
                    if (g) {
                        if (g.kind === 'add') sc = g.value + (cfg.runMods.goodGateBonus ?? 0);
                        else if (g.kind === 'sub') sc = -Math.min(m.unitCount, g.value);
                        else if (g.kind === 'mul') sc = m.unitCount * (g.value - 1);
                        else sc = Math.floor(m.unitCount / Math.max(1, g.value)) - m.unitCount;
                    } else {
                        const b = m.enemies.find(e => e.kind === 'guardian' && e.lane === l && Math.abs(e.y - row) < 1.5);
                        sc = b ? (avoidGuardian ? -9999 : -(b.touchCost ?? 10)) : 0;
                    }
                    if (sc > bestScore) { bestScore = sc; bestLane = l; }
                }
                targetLane = bestLane;
            }
            if (targetLane !== null) m.setLane(targetLane);
            if (useSkills) {
                const threat = m.enemies.filter(e => e.y > m.playerY && e.y - m.playerY < 6 && e.lane === m.playerCol).length;
                if (threat >= 3) {
                    for (let slot = 0; slot < m.skillCount; slot++) {
                        if (m.canUseSkillSlot(slot)) m.triggerSkillSlot(slot);
                    }
                }
            }
            const u0 = m.unitCount;
            const guardsBefore = m.enemies.filter(e => e.kind === 'guardian').map(e => ({ id: e.id, y: e.y, lane: e.lane }));
            m.tick(0.05);
            let gateTick = false;
            let negGateChosenTick = false;
            for (const g of m.gates) {
                if (g.resolved && !resolved.has(g.id)) {
                    resolved.add(g.id);
                    gateTick = true;
                    if (g.lane === m.playerCol && !g.good) negGateChosenTick = true;
                }
            }
            const guardsAfter = new Set(m.enemies.filter(e => e.kind === 'guardian').map(e => e.id));
            let guardContactThisTick = false;
            for (const gb of guardsBefore) {
                if (!guardsAfter.has(gb.id)) {
                    const touched = gb.y <= m.playerY + 0.25 && gb.lane === m.playerCol;
                    if (touched) guardContactThisTick = true;
                    else if (!gateTick) guardKilledPreContact += 1;
                }
            }
            if (m.unitCount < u0) {
                const loss = u0 - m.unitCount;
                if (guardContactThisTick) {
                    guardianLoss += loss;
                } else if (negGateChosenTick) {
                    gateLoss += loss;
                } else {
                    regularWaveLoss += loss;
                    if (m.progress >= 0.40) midLateRegularWaveLoss += loss;
                }
            }
        }
        return {
            phase: m.phase, endUnits: m.unitCount, gateLoss, guardianLoss,
            regularWaveLoss, midLateRegularWaveLoss, guardKilledPreContact,
        };
    };

    // Benchmark runs must all clear without killing lane-3 guardians pre-contact and suffer non-zero mid/late regular-wave attrition
    const benchmarks = [
        ['Stage 1 fresh', 1, 0, 'bushaoxin', false, false, 'fish'],
        ['Stage 1 fresh (gate-only)', 1, 0, 'bushaoxin', false, true, 'fish'],
        ['Stage 1 early', 1, 1, 'bushaoxin', false, false, 'fish'],
        ['Stage 1 mid', 1, 3, 'hangbao', false, false, 'fish'],
        ['Stage 2 early', 2, 1, 'bushaoxin', false, false, 'fish'],
        ['Stage 2 mid', 2, 3, 'hangbao', false, false, 'fish'],
        ['Stage 3 mid', 3, 3, 'hangbao', false, false, 'fish'],
        ['Stage 5 mid', 5, 3, 'hangbao', false, false, 'fish'],
        ['Stage 5 mid (gate-only)', 5, 3, 'hangbao', false, true, 'fish'],
        ['Stage 5 max', 5, 5, 'dajieguo', false, false, 'fish'],
        ['Stage 10 mid (cat skills)', 10, 3, 'hangbao', true, false, 'cat'],
        ['Stage 10 max', 10, 5, 'dajieguo', false, false, 'fish'],
        ['Stage 10 max (gate-only)', 10, 5, 'dajieguo', false, true, 'fish'],
        ['Stage 15 max', 15, 5, 'dajieguo', false, false, 'fish'],
    ];
    for (const [label, st, lv, wId, useSkills, avoidGuardian, heroId] of benchmarks) {
        const res = simOptimalRun(st, lv, wId, useSkills, avoidGuardian, heroId);
        assert.equal(res.phase, 'won', `${label} must remain completable: ${JSON.stringify(res)}`);
        assert.equal(res.guardKilledPreContact, 0, `${label} must not kill lane-3 guardian pre-contact: ${JSON.stringify(res)}`);
        assert.ok(res.regularWaveLoss > 0, `${label} regularWaveLoss must be > 0: ${JSON.stringify(res)}`);
        assert.ok(res.midLateRegularWaveLoss > 0, `${label} midLateRegularWaveLoss must be > 0: ${JSON.stringify(res)}`);
    }
});

test('in-match combat VFX & SFX trigger on squad gain/loss, boss rewards, weapon evolution, and lane shifts', () => {
    const { AudioFeedback } = require('../assets/scripts/platform/AudioFeedback.ts');
    const { composeZombieGate } = require('../assets/scripts/ui/combat/ZombieGatePresentation.ts');

    // 1. Positive gate (+N / x2) triggers squadDeltaFx, shockwaves, voxelDebris, HUD +N delta, and unit_gain SFX
    const mGain = play();
    mGain.enemies = [];
    mGain.weaponCrates = [];
    mGain.fireCooldown = 99;
    mGain.unitCount = 5;
    mGain.playerCol = 1;
    mGain.playerY = 0.99;
    mGain.gates = [
        gate({ id: 910, row: 1.01, lane: 1, side: 'left', defId: 'mul2' }),
        gate({ id: 911, row: 1.01, lane: 0, side: 'right', defId: 'sub1' }),
    ];
    mGain.tick(0.02);
    assert.equal(mGain.unitCount, 10);
    assert.ok(mGain.squadDeltaFx && mGain.squadDeltaFx.delta === 5 && mGain.squadDeltaFx.kind === 'mul');
    assert.ok(mGain.shockwaves.length >= 2, 'expected ring + pillar shockwaves on squad gain');
    assert.ok(mGain.voxelDebris.length >= 6, 'expected voxel celebration debris on squad gain');
    const gainSfx = mGain.drainSfxEvents();
    assert.ok(gainSfx.some(e => e.type === 'unit_gain' && e.intensity === 3));
    const gainCmds = composeZombieGate(mGain, null);
    assert.equal(new Set(gainCmds.map(c => c.id)).size, gainCmds.length, 'unique DrawCommand ids on squad gain');
    assert.ok(gainCmds.some(c => c.id === 'hudUnitsDelta' && c.text === '+5'));
    assert.ok(gainCmds.some(c => c.id === 'sqfx-edge-l'));
    assert.ok(gainCmds.some(c => c.id === 'voxelDebris2d'));

    // 2. Negative gate & enemy contact trigger squadHurtTimer, negative squadDeltaFx, crimson shockwave, HUD -N delta, and unit_loss SFX
    const mLoss = play();
    mLoss.enemies = [];
    mLoss.weaponCrates = [];
    mLoss.fireCooldown = 99;
    mLoss.unitCount = 8;
    mLoss.playerCol = 1;
    mLoss.playerY = 0.99;
    mLoss.gates = [
        gate({ id: 920, row: 1.01, lane: 1, side: 'left', defId: 'div2' }),
        gate({ id: 921, row: 1.01, lane: 0, side: 'right', defId: 'add1' }),
    ];
    mLoss.tick(0.02);
    assert.equal(mLoss.unitCount, 4);
    assert.ok(mLoss.squadHurtTimer > 0, 'expected squadHurtTimer on squad loss');
    assert.ok(mLoss.squadDeltaFx && mLoss.squadDeltaFx.delta === -4 && mLoss.squadDeltaFx.kind === 'div');
    assert.ok(mLoss.shockwaves.length >= 1, 'expected crimson shockwave on squad loss');
    assert.ok(mLoss.voxelDebris.length >= 7, 'expected shatter voxel debris on squad loss');
    const lossSfx = mLoss.drainSfxEvents();
    assert.ok(lossSfx.some(e => e.type === 'unit_loss' && e.intensity === 3));
    const lossCmds = composeZombieGate(mLoss, null);
    assert.equal(new Set(lossCmds.map(c => c.id)).size, lossCmds.length, 'unique DrawCommand ids on squad loss');
    assert.ok(lossCmds.some(c => c.id === 'hudUnitsDelta' && c.text === '−4'));

    // 3. Boss kill unit reward also triggers squad gain VFX + unit_gain SFX
    const mBoss = play();
    mBoss.gates = [];
    mBoss.weaponCrates = [];
    mBoss.unitCount = 5;
    mBoss.playerCol = 1;
    mBoss.playerY = 0;
    mBoss.enemies = [enemy({ id: 930, kind: 'elite', lane: 1, displayLane: 1, y: 2.0, hp: 1, maxHp: 30 })];
    mBoss.fireCooldown = 0;
    mBoss.tick(0.02);
    assert.ok(mBoss.unitCount > 5, 'elite kill should reward units');
    assert.ok(mBoss.squadDeltaFx && mBoss.squadDeltaFx.delta > 0 && mBoss.squadDeltaFx.kind === 'boss');
    const bossSfx = mBoss.drainSfxEvents();
    assert.ok(bossSfx.some(e => e.type === 'unit_gain'));

    // 4. Weapon crate evolution triggers weaponFx, shockwaves, HUD weapon banner + orb burst, and weapon_upgrade SFX
    const mWp = play();
    mWp.gates = [];
    mWp.enemies = [];
    mWp.unitCount = 6;
    mWp.weaponTier = 0;
    mWp.weaponName = '夯爆';
    mWp.weaponColor = '#ffd24c';
    mWp.playerCol = 1;
    mWp.playerY = 0;
    mWp.weaponCrates = [{ id: 940, lane: 1, y: 2.0, hp: 1, maxHp: 20, tier: 1, hitFlash: 0, claimed: false }];
    mWp.fireCooldown = 0;
    mWp.tick(0.02);
    assert.equal(mWp.weaponTier, 1);
    assert.ok(mWp.weaponFx && mWp.weaponFx.tier === 1 && mWp.weaponFx.name.includes('夯爆'));
    assert.ok(mWp.shockwaves.length >= 2, 'expected weapon evolution shockwaves & pillar');
    const wpSfx = mWp.drainSfxEvents();
    assert.ok(wpSfx.some(e => e.type === 'weapon_upgrade' && e.tier === 1));
    const wpCmds = composeZombieGate(mWp, null);
    assert.equal(new Set(wpCmds.map(c => c.id)).size, wpCmds.length, 'unique DrawCommand ids on weapon evolution');
    assert.ok(wpCmds.some(c => c.id === 'wpfx-ban-txt' && String(c.text).includes('武器进化')));
    assert.ok(wpCmds.some(c => c.id === 'hudWeaponUpTag'));
    assert.ok(wpCmds.some(c => c.id === 'hudWeaponAura'));

    // 5. Lane shift emits lane_shift SFX and dash sparks
    mWp.shiftLane(-1);
    assert.ok(mWp.drainSfxEvents().some(e => e.type === 'lane_shift'));

    // 6. All combat VFX states decay cleanly to 0 / null
    for (let i = 0; i < 45; i++) mWp.tick(0.04);
    assert.equal(mWp.weaponFx, null);
    assert.equal(mWp.shockwaves.length, 0);

    // 7. AudioFeedback synthesizes layered WebAudio notes for unit_gain, unit_loss, weapon_upgrade, and lane_shift
    const origAudioCtx = globalThis.AudioContext;
    let oscCount = 0;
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
                    frequency: { value: 440, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
                    connect() {},
                    start() {},
                    stop() {},
                };
            }
            createGain() {
                return {
                    gain: { value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
                    connect() {},
                };
            }
            createBuffer(_ch, len) { return { getChannelData: () => new Float32Array(len) }; }
            createBufferSource() { return { buffer: null, connect() {}, start() {}, stop() {} }; }
            createBiquadFilter() {
                return {
                    type: 'lowpass',
                    frequency: { value: 1000, setValueAtTime() {}, exponentialRampToValueAtTime() {} },
                    connect() {},
                };
            }
        };
        const af = new AudioFeedback();
        af.consume([
            { type: 'gate_good', intensity: 2 },
            { type: 'unit_gain', intensity: 3, delta: 5 },
        ]);
        const afterGain = oscCount;
        assert.ok(afterGain >= 10, `expected layered unit_gain oscillators, got ${afterGain}`);
        af.consume([
            { type: 'gate_bad', intensity: 2 },
            { type: 'unit_loss', intensity: 3, delta: -4 },
        ]);
        assert.ok(oscCount - afterGain >= 4, 'expected layered unit_loss shatter oscillators');
        const beforeWp = oscCount;
        af.consume([
            { type: 'crate_break', tier: 1 },
            { type: 'weapon_upgrade', tier: 1, intensity: 2 },
        ]);
        assert.ok(oscCount - beforeWp >= 12, 'expected layered weapon_upgrade evolution oscillators');
        const beforeLane = oscCount;
        af.consume([{ type: 'lane_shift' }]);
        assert.ok(oscCount > beforeLane, 'expected lane_shift oscillator');
    } finally {
        if (origAudioCtx === undefined) delete globalThis.AudioContext;
        else globalThis.AudioContext = origAudioCtx;
    }
});


