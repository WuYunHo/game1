const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../tools/typescript.cjs').register();
const {
    ZombieGateModel, ZG_RULES, WEAPONS, gateLabel, ENEMY_STATS,
} = require('../assets/scripts/ZombieGateModel.ts');
const { GATE_DEFS, WEAPON_CRATE_DEFS, resolveGateDef } = require('../assets/scripts/ZombieGateConfig.ts');
const {
    composeZombieGate, laneToX, worldToScreenY, laneFromX, BOARD_COLS, BORDER_LEFT, BORDER_RIGHT,
    GATE_COLS_LEFT, GATE_COLS_RIGHT, TILE_W, FISH_DRAW_PX, ENEMY_DRAW_PX, TANK_DRAW_PX,
} = require('../assets/scripts/ZombieGatePresentation.ts');

const play = () => {
    const m = new ZombieGateModel();
    m.start(1, { skipIntro: true });
    return m;
};

const enemy = (partial = {}) => ({
    id: 1, lane: 1, displayLane: 1, y: 4, ox: 0,
    bobX: 0, bobY: 0, hopT: 0, pauseTimer: 1,
    fromBobX: 0, fromBobY: 0, toBobX: 0, toBobY: 0,
    hp: 3, maxHp: 3, touchCost: 1, speed: 1.5,
    state: 'idle', kind: 'normal', laneStepTimer: 0, hitFlash: 0,
    ...partial,
});

const gate = (partial) => {
    const def = resolveGateDef(partial.defId || 'add3');
    const lane = partial.lane ?? (partial.side === 'right' ? 2 : 0);
    return {
        id: 1, row: 1, side: 'left', lane, resolved: false, resolveFlash: 0,
        defId: def.id, kind: def.kind, value: def.value, label: def.label, good: def.good,
        ...partial,
        lane,
    };
};

test('ready state does not advance until start', () => {
    const m = new ZombieGateModel();
    m.tick(1);
    assert.equal(m.phase, 'ready');
    assert.equal(m.playerY, 0);
    assert.equal(m.unitCount, ZG_RULES.initialUnits);
});

test('start plays intro burst then enters playing without moving yet', () => {
    const { buildIntroBurstPixels } = require('../assets/scripts/ZombieGatePresentation.ts');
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
    const { LEVEL_LEAD_IN } = require('../assets/scripts/ZombieGateLevel.ts');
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
    } = require('../assets/scripts/ZombieGateLevel.ts');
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
    } = require('../assets/scripts/ZombieGateLevel.ts');
    const { BATTLE_CONFIG, resolveGateDef } = require('../assets/scripts/ZombieGateConfig.ts');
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
    const { squadOffset, squadLayoutBottom } = require('../assets/scripts/ZombieGatePresentation.ts');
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

test('one volley cannot focus-melt a tank; damage spreads 1 hp at a time', () => {
    const m = play();
    m.gates = [];
    m.weaponCrates = [];
    m.unitCount = 10;
    m.weaponTier = 0;
    m.fireCooldown = 0;
    m.enemies = [enemy({ y: 2, hp: 3, maxHp: 3, kind: 'tank' })];
    m.playerY = 0;
    m.tick(0.02);
    assert.equal(m.enemies.length, 1);
    assert.equal(m.enemies[0].hp, 2);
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

test('3D combat pixel art bitmaps have valid RGBA buffers and non-empty pixels', () => {
    const { getCombatPixelBitmaps } = require('../assets/scripts/CombatPixelArt.ts');
    const bitmaps = getCombatPixelBitmaps();
    const required = [
        'trackCenter', 'trackSide', 'platformCurb', 'tunnelWall', 'tunnelPillar',
        'tunnelCeiling', 'crate0', 'crate1', 'crate2', 'shadow', 'lamp', 'lampGlow',
        'shot', 'muzzle', 'spark', 'aggro', 'exitGate', 'startLine',
        'gateCurtain', 'energyBeam',
    ];
    for (const key of required) {
        const bmp = bitmaps[key];
        assert.ok(bmp, `missing bitmap ${key}`);
        assert.ok(bmp.width >= 4 && bmp.height >= 4, `invalid size for ${key}`);
        assert.equal(bmp.data.length, bmp.width * bmp.height * 4, `RGBA length mismatch for ${key}`);
        let nonZeroAlpha = 0;
        for (let i = 3; i < bmp.data.length; i += 4) {
            if (bmp.data[i] > 0) nonZeroAlpha++;
        }
        assert.ok(nonZeroAlpha > 0, `empty bitmap ${key}`);
    }
});

test('3D voxel models build valid culled geometries under 16-bit index limit', () => {
    const {
        buildArchBayGeometry, buildWallBayGeometry, buildPlatformSegGeometry,
        buildRoadSegGeometry, buildCrateGeometry, buildCrateGlowGeometry,
        buildCoralGeometry, buildShotGeometry, buildExitGateGeometry,
        buildGatePedestalGeometry, buildGateArchGeometry, buildGateGlowGeometry,
        buildFishGeometry, buildDragonGeometry, buildBookGeometry, buildCatGeometry,
        buildAxeGeometry, buildHeroVoxelGeometry, buildSquirrelGeometry,
        buildBushaoxinWeaponGeometry, buildShaoxinWeaponGeometry, buildHangbaoWeaponGeometry,
        buildHongwenWeaponGeometry, buildDajieguoWeaponGeometry, buildWeaponVoxelGeometry,
    } = require('../assets/scripts/CombatVoxelModels.ts');

    const fishGeo = buildFishGeometry();
    const dragonGeo = buildDragonGeometry();
    const bookGeo = buildBookGeometry();
    const catGeo = buildCatGeometry();
    const axeGeo = buildAxeGeometry();
    const bushaoxinGeo = buildBushaoxinWeaponGeometry();
    const shaoxinGeo = buildShaoxinWeaponGeometry();
    const hangbaoGeo = buildHangbaoWeaponGeometry();
    const hongwenGeo = buildHongwenWeaponGeometry();
    const dajieguoGeo = buildDajieguoWeaponGeometry();
    const squirrelGeo = buildSquirrelGeometry();
    const gateAddGeo = buildGateArchGeometry('add');

    const models = [
        ['archBay', buildArchBayGeometry()],
        ['wallBay', buildWallBayGeometry()],
        ['platformSeg', buildPlatformSegGeometry()],
        ['roadSeg', buildRoadSegGeometry()],
        ['crate0', buildCrateGeometry(0)],
        ['crate1', buildCrateGeometry(1)],
        ['crate2', buildCrateGeometry(2)],
        ['crateGlow0', buildCrateGlowGeometry(0)],
        ['crateGlow1', buildCrateGlowGeometry(1)],
        ['crateGlow2', buildCrateGlowGeometry(2)],
        ['coralRose', buildCoralGeometry(true)],
        ['coralJade', buildCoralGeometry(false)],
        ['shot', buildShotGeometry()],
        ['exitGate', buildExitGateGeometry()],
        ['gatePedestal', buildGatePedestalGeometry()],
        ['gateAdd', gateAddGeo],
        ['gateSub', buildGateArchGeometry('sub')],
        ['gateMul', buildGateArchGeometry('mul')],
        ['gateDiv', buildGateArchGeometry('div')],
        ['gateGlowAdd', buildGateGlowGeometry('add')],
        ['gateGlowSub', buildGateGlowGeometry('sub')],
        ['gateGlowMul', buildGateGlowGeometry('mul')],
        ['gateGlowDiv', buildGateGlowGeometry('div')],
        ['fish', fishGeo],
        ['dragon', dragonGeo],
        ['book', bookGeo],
        ['cat', catGeo],
        ['axe', axeGeo],
        ['weaponBushaoxin', bushaoxinGeo],
        ['weaponShaoxin', shaoxinGeo],
        ['weaponHangbao', hangbaoGeo],
        ['weaponHongwen', hongwenGeo],
        ['weaponDajieguo', dajieguoGeo],
        ['squirrel', squirrelGeo],
    ];

    for (const [name, geo] of models) {
        const vertCount = geo.positions.length / 3;
        assert.ok(vertCount > 0, `${name} should have vertices`);
        assert.ok(vertCount < 65535, `${name} exceeds 16-bit vertex limit: ${vertCount}`);
        assert.equal(geo.normals.length, vertCount * 3, `${name} normals mismatch`);
        assert.equal(geo.uvs.length, vertCount * 2, `${name} uvs mismatch`);
        assert.equal(geo.colors.length, vertCount * 4, `${name} colors mismatch`);
        assert.equal(geo.indices.length, geo.faceCount * 6, `${name} indices mismatch`);
        // Hidden-face culling should reduce emitted faces well below 6 faces per voxel
        assert.ok(geo.faceCount < geo.voxelCount * 6, `${name} did not cull internal faces`);
        for (const idx of geo.indices) {
            assert.ok(idx >= 0 && idx < vertCount, `${name} out-of-range index ${idx}`);
        }
    }

    for (const [label, hGeo] of [['fish', fishGeo], ['dragon', dragonGeo], ['book', bookGeo], ['cat', catGeo], ['axe', axeGeo]]) {
        assert.ok(Math.abs(hGeo.minPos.y) < 1e-6, `${label} should ground at y=0, got ${hGeo.minPos.y}`);
        assert.ok(hGeo.maxPos.y >= 1.15 && hGeo.maxPos.y <= 1.65, `${label} height ${hGeo.maxPos.y}`);
    }
    for (const [label, wGeo] of [['bushaoxin', bushaoxinGeo], ['shaoxin', shaoxinGeo], ['hangbao', hangbaoGeo], ['hongwen', hongwenGeo], ['dajieguo', dajieguoGeo]]) {
        assert.ok(Math.abs(wGeo.minPos.y) < 1e-6, `weapon ${label} should ground at y=0, got ${wGeo.minPos.y}`);
        assert.ok(wGeo.maxPos.x - wGeo.minPos.x >= 1.1, `weapon ${label} length ${wGeo.maxPos.x - wGeo.minPos.x}`);
    }
    assert.ok(buildWeaponVoxelGeometry('dajieguo').faceCount > 50);
    assert.ok(buildHeroVoxelGeometry('cat').faceCount > 50);
    assert.ok(Math.abs(squirrelGeo.minPos.y) < 1e-6, `squirrel should ground at y=0, got ${squirrelGeo.minPos.y}`);
    assert.ok(Math.abs(gateAddGeo.minPos.y) < 1e-6, `gate arch should ground at y=0, got ${gateAddGeo.minPos.y}`);
    assert.ok(squirrelGeo.maxPos.y >= 1.1 && squirrelGeo.maxPos.y <= 1.4, `squirrel height ${squirrelGeo.maxPos.y}`);
    assert.ok(gateAddGeo.maxPos.y >= 1.7 && gateAddGeo.maxPos.y <= 2.1, `gate height ${gateAddGeo.maxPos.y}`);
});


test('meta dual-currency settlement awards rice on defeat and VISA cores on clear/charge/achievements', () => {
    const {
        createDefaultMetaSave, settleMetaRun, VISA_CHARGE_MAX,
    } = require('../assets/scripts/RogueliteMeta.ts');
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
    } = require('../assets/scripts/RogueliteMeta.ts');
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
    } = require('../assets/scripts/RogueliteMeta.ts');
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
    } = require('../assets/scripts/RogueliteMeta.ts');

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
    } = require('../assets/scripts/RogueliteMeta.ts');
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
    const { MetaProgressService, META_SAVE_KEY, createMemoryStorageAdapter } = require('../assets/scripts/MetaProgressService.ts');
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

test('OutOfMatchIcons defines valid 12x12 pixel glyphs and outline shells', () => {
    const { OUT_MATCH_ICONS, OUT_ICON_GRID, outOfMatchIconPixels } = require('../assets/scripts/OutOfMatchIcons.ts');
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
    const { composeOutOfMatchUi, outOfMatchHitTargets } = require('../assets/scripts/OutOfMatchUi.ts');
    const { createDefaultMetaSave, rollBlessingOffer } = require('../assets/scripts/RogueliteMeta.ts');
    const meta = createDefaultMetaSave();
    const offer = rollBlessingOffer(meta);
    const pages = [
        { page: 'lobby' },
        { page: 'lobby', lobbyInfoOpen: true },
        { page: 'lobby', meta: { ...meta, rice: 100 } },
        { page: 'heroes', heroTab: 'roster' },
        { page: 'heroes', heroTab: 'talents' },
        { page: 'heroes', heroTab: 'armory' },
        { page: 'weapons' },
        { page: 'weapons', previewWeaponId: 'dajieguo' },
        { page: 'blessing', blessingOffer: offer },
        { page: 'talents' },
        { page: 'armory' },
        { page: 'stages', stagePage: 0 },
        { page: 'stages', stagePage: 1 },
        { page: 'stages', stagePage: 0, meta: { ...meta, highestClearedStage: 6, unlockedStages: [1, 2, 3, 4, 5, 6, 7], clearedStages: [1, 2, 3, 4, 5, 6], selectedStage: 1 } },
        { page: 'archive', archiveTab: 'ach' },
        { page: 'archive', archiveTab: 'bless' },
        { page: 'results', result: 'won', score: 250, kills: 15, peakUnits: 10, elapsed: 72 },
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

test('unified BATTLE_CONFIG defines enemy stats, weapon tiers, and scales to stage duration', () => {
    const {
        BATTLE_CONFIG, ENEMY_DEFS, WEAPON_DEFS, WEAPON_CRATE_DEFS, computeCombatLength,
    } = require('../assets/scripts/ZombieGateConfig.ts');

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
    const { BATTLE_CONFIG } = require('../assets/scripts/ZombieGateConfig.ts');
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
    const { ENEMY_DEFS } = require('../assets/scripts/ZombieGateConfig.ts');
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
    const { densityAt } = require('../assets/scripts/ZombieGateLevel.ts');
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

test('skill button hit boxes stay in bounds and never overlap move pads across heights', () => {
    const { skillButtonHit } = require('../assets/scripts/ZombieGatePresentation.ts');
    const { movePadHit } = require('../assets/scripts/MovePadUi.ts');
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

test('progressive enemy hp scaling, lane-focused aiming, and long-range spitter pressure', () => {
    const { ENEMY_DEFS, enemyHpAt } = require('../assets/scripts/ZombieGateConfig.ts');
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

test('mascot heroes avoid brand names, support preview vs deploy, persist, and expose 3D viewport', () => {
    const {
        HERO_DEFS, createDefaultMetaSave, selectMetaHero, computeMetaOverview,
        buildRunConfigFromMeta, settleMetaRun, sanitizeMetaSave,
    } = require('../assets/scripts/RogueliteMeta.ts');
    const { MetaProgressService, createMemoryStorageAdapter } = require('../assets/scripts/MetaProgressService.ts');
    const { composeOutOfMatchUi, heroShowcaseViewport, outOfMatchHitTargets } = require('../assets/scripts/OutOfMatchUi.ts');

    assert.equal(HERO_DEFS.length, 5);
    assert.deepEqual(HERO_DEFS.map(h => h.id), ['fish', 'dragon', 'book', 'cat', 'axe']);
    // Ensure no explicit AI trademark names appear in hero display strings
    const forbidden = /deepseek|chatgpt|claude|gemini|grok/i;
    for (const h of HERO_DEFS) {
        assert.equal(forbidden.test(`${h.name} ${h.codename} ${h.role} ${h.passiveTitle} ${h.passiveDesc}`), false, `brand name leaked in ${h.id}`);
    }

    const mem = createMemoryStorageAdapter();
    const svc = new MetaProgressService(mem);
    assert.equal(svc.getState().selectedHero, 'fish');

    const pickAxe = svc.selectHero('axe');
    assert.equal(pickAxe.ok, true);
    assert.equal(svc.getState().selectedHero, 'axe');

    // Persistence, legacy migration & invalid hero fallback
    const svcReload = new MetaProgressService(mem);
    assert.equal(svcReload.getState().selectedHero, 'axe');
    assert.equal(sanitizeMetaSave({ selectedHero: 'gemini' }).selectedHero, 'cat');
    assert.equal(sanitizeMetaSave({ selectedHero: 'unknown-bot' }).selectedHero, 'fish');

    // Distinct passives reflect in overview, run config, model, presentation, and settlement
    const axeOv = computeMetaOverview(svc.getState());
    assert.equal(axeOv.initialUnits, 2);
    assert.ok(axeOv.damageMul > 1.2);
    const axeCfg = buildRunConfigFromMeta(svc.getState(), null);
    assert.equal(axeCfg.heroId, 'axe');
    assert.equal(axeCfg.heroAsset, 'grok-axe');
    const m = new ZombieGateModel();
    m.start(axeCfg.stage, { skipIntro: true, runMods: axeCfg.runMods });
    assert.equal(m.heroAsset, 'grok-axe');
    assert.equal(m.unitCount, 2);
    const combatCmds = composeZombieGate(m, null);
    assert.ok(combatCmds.some(c => c.id === 'unit-0' && c.asset === 'grok-axe'));

    // Dragon adds max units; Book adds range & rice yield; Cat speeds up fire rate
    const dragonSave = selectMetaHero(createDefaultMetaSave(), 'dragon').save;
    assert.equal(computeMetaOverview(dragonSave).maxUnits, 52);

    const bookSave = selectMetaHero(createDefaultMetaSave(), 'book').save;
    assert.ok(computeMetaOverview(bookSave).fireRange > 6.3);
    const baseSettle = settleMetaRun(createDefaultMetaSave(), {
        won: true, stage: 1, score: 200, kills: 20, peakUnits: 10, elapsed: 72, affixes: [], blessingId: null,
    });
    const bookSettle = settleMetaRun(bookSave, {
        won: true, stage: 1, score: 200, kills: 20, peakUnits: 10, elapsed: 72, affixes: [], blessingId: null,
    });
    assert.ok(bookSettle.settlement.riceEarned > baseSettle.settlement.riceEarned);

    const catSave = selectMetaHero(createDefaultMetaSave(), 'cat').save;
    assert.ok(computeMetaOverview(catSave).intervalMul < 0.9);

    // Hero Main Screen UI exposes 2 sub-tabs, 5 preview cards, deploy button, and non-overlapping 3D viewport
    const hits = outOfMatchHitTargets({ page: 'heroes', heroTab: 'roster', previewHeroId: 'dragon', meta: svc.getState() }, 1280);
    const hitIds = new Set(hits.map(h => h.id));
    for (const id of ['lobby', 'heroes', 'weapons', 'stages', 'archive', 'hero-tab-roster', 'hero-tab-talents', 'deploy-hero']) {
        assert.ok(hitIds.has(id), `missing hit target ${id}`);
    }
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
    // Second row cards must be left-aligned with first row columns 0 and 1
    const byId = new Map(hits.map(h => [h.id, h]));
    assert.equal(byId.get('preview-hero-cat').x0, byId.get('preview-hero-fish').x0, 'row 2 col 0 should left-align with row 1 col 0');
    assert.equal(byId.get('preview-hero-axe').x0, byId.get('preview-hero-dragon').x0, 'row 2 col 1 should left-align with row 1 col 1');
    const heroCmds = composeOutOfMatchUi({ page: 'heroes', heroTab: 'roster', previewHeroId: 'dragon', meta: svc.getState() }, null, 1280);
    assert.ok(heroCmds.some(c => c.id === 'hero-name' && String(c.text).includes('银鳞龙')));
    assert.ok(heroCmds.some(c => c.id === 'btn-deploy-hero-txt' && String(c.text).includes('设为上阵')));
});

test('cleared-stages leaderboard sorts descending and formats cleared stage counts', () => {
    const { buildFallbackClearedBoard, formatClearedStagesLabel } = require('../assets/scripts/LeaderboardUi.ts');
    const { composeLeaderboardOverlay } = require('../assets/scripts/ZombieGatePresentation.ts');
    const rows = buildFallbackClearedBoard(7);
    assert.equal(rows.length, 3);
    for (let i = 1; i < rows.length; i++) {
        assert.ok((rows[i - 1].clearedStages ?? rows[i - 1].score) >= (rows[i].clearedStages ?? rows[i].score));
    }
    assert.equal(formatClearedStagesLabel({ name: '我', score: 7, clearedStages: 7, self: true }), '7 关');
    const cmds = composeLeaderboardOverlay(rows, null, 1280);
    assert.ok(cmds.some(c => c.id === 'lbTitle' && c.text === '好友通关榜'));
    assert.ok(cmds.some(c => c.id === 'lbSub' && c.text === '微信好友 · 最高通关数'));
    assert.ok(cmds.some(c => c.id === 'lbScore0' && typeof c.text === 'string' && c.text.endsWith(' 关')));
});

test('lobby page defaults to minimalist CTA + foldable bar and expands pre-battle info on demand', () => {
    const { composeOutOfMatchUi, outOfMatchHitTargets } = require('../assets/scripts/OutOfMatchUi.ts');
    const { createDefaultMetaSave } = require('../assets/scripts/RogueliteMeta.ts');
    const meta = createDefaultMetaSave();

    const collapsedHits = outOfMatchHitTargets({ page: 'lobby', meta }, 1280);
    const collapsedIds = collapsedHits.map(h => h.id);
    // Only topBar (leaderboard, settings), 5-tab bottomNav (lobby, heroes, weapons, stages, archive), foldable bar, and Start CTA
    assert.deepEqual(
        collapsedIds.slice().sort(),
        ['archive', 'heroes', 'leaderboard', 'lobby', 'settings', 'stages', 'start-flow', 'toggle-lobby-info', 'weapons'],
    );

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
    } = require('../assets/scripts/RogueliteMeta.ts');
    const { composeOutOfMatchUi, weaponShowcaseViewport, outOfMatchHitTargets } = require('../assets/scripts/OutOfMatchUi.ts');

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
    for (const id of ['lobby', 'heroes', 'weapons', 'stages', 'archive', 'weapon-primary']) {
        assert.ok(hitIds.has(id), `missing hit target ${id} on weapons page`);
    }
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

    const unlockedHits = outOfMatchHitTargets({ page: 'weapons', previewWeaponId: 'hangbao', meta: save }, 1280);
    assert.ok(unlockedHits.some(h => h.id === 'weapon-upgrade'), 'unlocked weapon should expose rice upgrade button');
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
