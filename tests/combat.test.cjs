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
    assert.ok(plan.total >= 90 && plan.total <= 260, `total ${plan.total}`);
    assert.ok(plan.maxPack <= 12);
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
    assert.ok(plan.doubleBad <= 1, 'double-penalty should be rare / late');
    const first = rows[0];
    const firstDefs = [resolveGateDef(first.left), resolveGateDef(first.right)];
    assert.ok(firstDefs.some(g => g.kind === 'add' && g.value === 1), 'first door offers +1');
    assert.ok(firstDefs.every(g => !(g.kind === 'sub' && g.value >= 2)), 'first door never −2+');
    const mulRows = rows.filter(row => resolveGateDef(row.left).kind === 'mul' || resolveGateDef(row.right).kind === 'mul');
    assert.equal(mulRows.length, 0, '×2 should not appear in early stage');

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
    assert.equal(ENEMY_DEFS.normal.attackPower, 1);
    assert.equal(ENEMY_DEFS.tank.hp, 6);
    assert.equal(ENEMY_DEFS.tank.attackPower, 3);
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
    m.unitCount = 4; // capped at maxSquadDamageScale=4 per hit -> 4 dmg per volley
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
    m.fireCooldown = 0;
    m.tick(0.02); // 4 charge
    m.fireCooldown = 0;
    m.tick(0.02); // +4 = 8 charge -> upgrades -1 -> +1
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
    m.fireCooldown = 0;
    m.tick(0.02);
    m.fireCooldown = 0;
    m.tick(0.02);
    assert.equal(gMul.kind, 'mul');
    assert.equal(gMul.value, 2);
});

test('bottom three active skills work with cooldown/charge and kill-streak fever triggers', () => {
    const { BATTLE_CONFIG } = require('../assets/scripts/core/ZombieGateConfig.ts');
    const m = play();
    m.gates = [];
    m.enemies = [];
    m.weaponCrates = [];
    const baseInterval = m.weapon.interval;
    const baseDmg = m.weapon.damage;
    const basePellets = m.weapon.pellets;

    assert.equal(m.triggerSkill('focus'), true);
    assert.equal(m.triggerSkill('focus'), false); // on cooldown
    assert.ok(m.weapon.interval < baseInterval);
    assert.ok(m.weapon.damage > baseDmg);
    assert.ok(m.weapon.pellets > basePellets);

    // Shield blocks contact + projectile damage and rams enemies
    assert.equal(m.triggerSkill('shield'), true);
    const speedWithShield = m.currentForwardSpeed;
    assert.ok(speedWithShield > m.baseForwardSpeed);
    m.unitCount = 3;
    m.enemies = [enemy({ id: 201, lane: m.playerCol, y: m.playerY + 0.05, hp: 3, maxHp: 3, touchCost: 2, state: 'chase' })];
    m.enemyProjectiles = [{ id: 202, lane: m.playerCol, y: m.playerY + 0.05, speed: 3, damage: 2, color: '#8ef056' }];
    m.tick(0.02);
    assert.equal(m.unitCount, 3, 'shield should prevent unit loss from contact and projectiles');
    assert.equal(m.enemies.length, 0, 'shield ram should destroy 3-hp enemy');

    // Wave ultimate clears enemies, projectiles, and damages crates
    m.waveCharge = BATTLE_CONFIG.skills.wave.maxCharge;
    assert.equal(m.canUseSkill('wave'), true);
    m.enemies = [enemy({ id: 203, lane: 0, y: m.playerY + 6, hp: 5, maxHp: 5 })];
    m.enemyProjectiles = [{ id: 204, lane: 2, y: m.playerY + 4, speed: 3, damage: 1, color: '#8ef056' }];
    m.weaponCrates = [{ id: 205, lane: 1, y: m.playerY + 5, hp: 20, maxHp: 20, tier: 1, hitFlash: 0, claimed: false }];
    assert.equal(m.triggerSkill('wave'), true);
    assert.equal(m.waveCharge, 0);
    assert.equal(m.enemies.length, 0);
    assert.equal(m.enemyProjectiles.length, 0);
    assert.ok(m.weaponCrates[0].hp < 20);

    // Kill-streak triggers Fever
    m.focusTimer = 0;
    m.focusCooldown = 0;
    m.unitCount = 10;
    m.enemies = Array.from({ length: BATTLE_CONFIG.fever.triggerCombo }, (_, idx) =>
        enemy({ id: 300 + idx, lane: m.playerCol, y: m.playerY + 2 + idx * 0.1, hp: 1, maxHp: 1 }),
    );
    m.fireCooldown = 0;
    m.tick(0.02);
    assert.ok(m.combo >= BATTLE_CONFIG.fever.triggerCombo);
    assert.equal(m.feverActive, true);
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

