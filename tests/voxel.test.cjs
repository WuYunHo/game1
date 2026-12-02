const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
    ZombieGateModel, ZG_RULES, WEAPONS, gateLabel, ENEMY_STATS,
    GATE_DEFS, WEAPON_CRATE_DEFS, resolveGateDef,
    composeZombieGate, laneToX, worldToScreenY, laneFromX, BOARD_COLS, BORDER_LEFT, BORDER_RIGHT,
    GATE_COLS_LEFT, GATE_COLS_RIGHT, TILE_W, FISH_DRAW_PX, ENEMY_DRAW_PX, TANK_DRAW_PX,
    play, enemy, gate,
} = require('./helpers.cjs');

test('3D combat pixel art bitmaps have valid RGBA buffers and non-empty pixels', () => {
    const { getCombatPixelBitmaps } = require('../assets/scripts/render3d/CombatPixelArt.ts');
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
    } = require('../assets/scripts/render3d/voxel/index.ts');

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


