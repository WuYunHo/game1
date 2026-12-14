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
        'tunnelCeiling', 'tunnelCeilingRed', 'tunnelCeilingYellow', 'crate0', 'crate1', 'crate2', 'shadow', 'lamp', 'lampGlow',
        'shot', 'muzzle', 'spark', 'aggro', 'exitGate', 'startLine',
        'gateCurtain', 'energyBeam', 'roadDetail', 'stoneDetail',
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

test('greedy meshing, static bay/road merging, LOD models, and HUD frame signature stay within budget', () => {
    const {
        buildArchBayGeometry, buildWallBayGeometry, buildPlatformSegGeometry,
        buildRoadSegGeometry, buildCoralGeometry, buildSquirrelGeometry,
        buildSquirrelLodGeometry, buildHeroLodGeometry, buildFishGeometry,
        mergeVoxelGeometries,
    } = require('../assets/scripts/render3d/voxel/index.ts');
    const { combatHudFrameSignature } = require('../assets/scripts/ui/combat/ZombieGatePresentation.ts');

    const roadRow = buildRoadSegGeometry();
    assert.ok(roadRow.faceCount < 700, `greedy roadSeg should stay compact, got ${roadRow.faceCount} faces`);

    const squirrelFull = buildSquirrelGeometry();
    const squirrelLod = buildSquirrelLodGeometry();
    assert.ok(squirrelLod.faceCount < squirrelFull.faceCount * 0.35, `squirrelLod (${squirrelLod.faceCount}) should be <35% of full (${squirrelFull.faceCount})`);
    assert.ok(Math.abs(squirrelLod.minPos.y) < 1e-6 && squirrelLod.maxPos.y >= 1.1 && squirrelLod.maxPos.y <= 1.45);

    const fishFull = buildFishGeometry();
    for (const heroId of ['fish', 'dragon', 'book', 'cat', 'axe']) {
        const lod = buildHeroLodGeometry(heroId);
        assert.ok(lod.faceCount < fishFull.faceCount * 0.35, `${heroId} LOD (${lod.faceCount}) should be <35% of full hero faces (${fishFull.faceCount})`);
        assert.ok(Math.abs(lod.minPos.y) < 1e-6 && lod.maxPos.y >= 1.05 && lod.maxPos.y <= 1.6);
    }

    const mergedBay = mergeVoxelGeometries([
        { geo: buildWallBayGeometry(), x: 4.95, y: 0, z: 0, rotYDeg: 0 },
        { geo: buildWallBayGeometry(), x: -4.95, y: 0, z: 4.7, rotYDeg: 180 },
        { geo: buildArchBayGeometry(), x: 0, y: 0, z: 0, rotYDeg: 0 },
        { geo: buildCoralGeometry(false), x: 3.82, y: 0.63, z: 2.256, rotYDeg: -30, scale: 1.08 },
        { geo: buildCoralGeometry(true), x: -3.82, y: 0.63, z: 2.256, rotYDeg: 20, scale: 1.08 },
    ]);
    const mergedVerts = mergedBay.positions.length / 3;
    assert.ok(mergedVerts < 65535, `merged tunnel bay must fit 16-bit indices, got ${mergedVerts}`);

    const m = play();
    const hud = { controlMode: 'buttons', controlPopupOpen: false, paused: false };
    const pad = { left: false, right: false };
    let redraws = 0;
    let lastSig = '';
    for (let f = 0; f < 120; f++) {
        m.tick(1 / 60);
        const sig = combatHudFrameSignature(m, pad, hud, 1280);
        if (sig !== lastSig) {
            lastSig = sig;
            redraws++;
        }
    }
    assert.ok(redraws < 55, `HUD should skip most unchanged frames over 120 ticks, redrew ${redraws}`);
});

test('voxel models support 1, 1/2, and 1/4 resolution downsampling with grounded bounds and shrinking complexity', () => {
    const {
        buildHeroVoxelGeometry, buildSquirrelGeometry, buildWeaponVoxelGeometry,
    } = require('../assets/scripts/render3d/voxel/index.ts');

    for (const heroId of ['fish', 'dragon', 'book', 'cat', 'axe']) {
        const g1 = buildHeroVoxelGeometry(heroId, 1);
        const g2 = buildHeroVoxelGeometry(heroId, 2);
        const g4 = buildHeroVoxelGeometry(heroId, 4);
        assert.ok(g1.voxelCount > g2.voxelCount && g2.voxelCount > g4.voxelCount, `${heroId} voxel count should shrink across 1 -> 1/2 -> 1/4`);
        assert.ok(g1.faceCount > g2.faceCount && g2.faceCount > g4.faceCount, `${heroId} face count should shrink across 1 -> 1/2 -> 1/4`);
        for (const [label, g] of [['1', g1], ['1/2', g2], ['1/4', g4]]) {
            assert.ok(g.positions.length > 0 && g.positions.length / 3 < 65535, `${heroId}@${label} vertex count`);
            assert.ok(Math.abs(g.minPos.y) < 1e-6, `${heroId}@${label} should ground at y=0, got ${g.minPos.y}`);
            assert.ok(g.maxPos.y >= 1.1 && g.maxPos.y <= 1.85, `${heroId}@${label} height ${g.maxPos.y}`);
        }
    }

    const sq1 = buildSquirrelGeometry(1);
    const sq2 = buildSquirrelGeometry(2);
    const sq4 = buildSquirrelGeometry(4);
    assert.ok(sq1.voxelCount > sq2.voxelCount && sq2.voxelCount > sq4.voxelCount);
    assert.ok(sq1.faceCount > sq2.faceCount && sq2.faceCount > sq4.faceCount);
    for (const [label, g] of [['1', sq1], ['1/2', sq2], ['1/4', sq4]]) {
        assert.ok(Math.abs(g.minPos.y) < 1e-6, `squirrel@${label} minY=${g.minPos.y}`);
        assert.ok(g.maxPos.y >= 1.1 && g.maxPos.y <= 1.6, `squirrel@${label} maxY=${g.maxPos.y}`);
    }

    for (const weaponId of ['bushaoxin', 'shaoxin', 'hangbao', 'hongwen', 'dajieguo']) {
        const w1 = buildWeaponVoxelGeometry(weaponId, 1);
        const w2 = buildWeaponVoxelGeometry(weaponId, 2);
        const w4 = buildWeaponVoxelGeometry(weaponId, 4);
        assert.ok(w1.voxelCount > w2.voxelCount && w2.voxelCount > w4.voxelCount);
        for (const [label, g] of [['1', w1], ['1/2', w2], ['1/4', w4]]) {
            assert.ok(Math.abs(g.minPos.y) < 1e-6, `weapon ${weaponId}@${label} minY=${g.minPos.y}`);
            assert.ok(g.positions.length > 0);
        }
    }
});

test('V6 3D voxel hero and squirrel models build valid grounded geometries across 1, 1/2, and 1/4 resolutions', () => {
    const {
        buildFishGeometry, buildDragonGeometry, buildBookGeometry,
        buildCatGeometry, buildAxeGeometry, buildSquirrelGeometry,
        buildHeroVoxelGeometry, buildHeroLodGeometry, buildSquirrelLodGeometry,
    } = require('../assets/scripts/render3d/voxel/index.ts');

    const builders = [
        ['fish', buildFishGeometry],
        ['dragon', buildDragonGeometry],
        ['book', buildBookGeometry],
        ['cat', buildCatGeometry],
        ['axe', buildAxeGeometry],
    ];

    for (const [heroId, fn] of builders) {
        const g1 = fn(1);
        const g2 = buildHeroVoxelGeometry(heroId, 2);
        const g4 = buildHeroVoxelGeometry(heroId, 4);
        const lod = buildHeroLodGeometry(heroId);

        assert.equal(lod.faceCount, g2.faceCount, `${heroId} LOD matches 1/2 resolution`);
        assert.ok(g1.voxelCount > g2.voxelCount && g2.voxelCount > g4.voxelCount, `${heroId} voxel count should shrink across 1 -> 1/2 -> 1/4`);
        assert.ok(g1.faceCount > g2.faceCount && g2.faceCount > g4.faceCount, `${heroId} face count should shrink across 1 -> 1/2 -> 1/4`);

        for (const [label, g] of [['1', g1], ['1/2', g2], ['1/4', g4]]) {
            const vertCount = g.positions.length / 3;
            assert.ok(vertCount > 0 && vertCount < 65535, `${heroId}@${label} vertex count ${vertCount}`);
            assert.equal(g.normals.length, vertCount * 3);
            assert.equal(g.uvs.length, vertCount * 2);
            assert.equal(g.colors.length, vertCount * 4);
            assert.equal(g.indices.length, g.faceCount * 6);
            assert.ok(g.faceCount < g.voxelCount * 6, `${heroId}@${label} did not cull internal faces`);
            assert.ok(Math.abs(g.minPos.y) < 1e-6, `${heroId}@${label} should ground at y=0, got ${g.minPos.y}`);
            assert.ok(g.maxPos.y >= 1.15 && g.maxPos.y <= 1.65, `${heroId}@${label} height ${g.maxPos.y}`);
        }
    }

    const sq1 = buildSquirrelGeometry(1);
    const sq2 = buildSquirrelGeometry(2);
    const sq4 = buildSquirrelGeometry(4);
    assert.equal(buildSquirrelLodGeometry().faceCount, sq2.faceCount, 'V6 squirrel LOD matches 1/2 resolution');
    assert.ok(sq1.voxelCount > sq2.voxelCount && sq2.voxelCount > sq4.voxelCount, 'V6 squirrel voxel count shrinks 1 -> 1/2 -> 1/4');
    assert.ok(sq1.faceCount > sq2.faceCount && sq2.faceCount > sq4.faceCount, 'V6 squirrel face count shrinks 1 -> 1/2 -> 1/4');
    for (const [label, g] of [['1', sq1], ['1/2', sq2], ['1/4', sq4]]) {
        const vertCount = g.positions.length / 3;
        assert.ok(vertCount > 0 && vertCount < 65535, `V6 squirrel@${label} vertex count ${vertCount}`);
        assert.equal(g.normals.length, vertCount * 3);
        assert.equal(g.uvs.length, vertCount * 2);
        assert.equal(g.colors.length, vertCount * 4);
        assert.equal(g.indices.length, g.faceCount * 6);
        assert.ok(g.faceCount < g.voxelCount * 6, `V6 squirrel@${label} did not cull internal faces`);
        assert.ok(Math.abs(g.minPos.y) < 1e-6, `V6 squirrel@${label} should ground at y=0, got ${g.minPos.y}`);
        assert.ok(g.maxPos.y >= 1.1 && g.maxPos.y <= 1.45, `V6 squirrel@${label} height ${g.maxPos.y}`);
    }
});

test('baked tunnel/road lighting stays in [0, 1], adds smooth warm falloff, and procedural glows have soft gradients', () => {
    const {
        buildArchBayGeometry, buildWallBayGeometry, buildWallLanternGeometry, buildPlatformSegGeometry,
        buildRoadSegGeometry, buildCoralGeometry, mergeVoxelGeometries,
        bakeTunnelBayLighting, bakeRoadChunkLighting,
    } = require('../assets/scripts/render3d/voxel/index.ts');
    const { getCombatPixelBitmaps } = require('../assets/scripts/render3d/CombatPixelArt.ts');

    const lanternGeo = buildWallLanternGeometry();
    assert.ok(lanternGeo.faceCount > 80 && lanternGeo.positions.length / 3 < 4000, `wallLantern faceCount=${lanternGeo.faceCount}`);

    const rawBay = mergeVoxelGeometries([
        { geo: buildWallBayGeometry(), x: 4.95, y: 0, z: 0, rotYDeg: 0 },
        { geo: buildWallBayGeometry(), x: -4.95, y: 0, z: 4.7, rotYDeg: 180 },
        { geo: buildArchBayGeometry(), x: 0, y: 0, z: 0, rotYDeg: 0 },
        { geo: lanternGeo, x: 4.20, y: 2.24, z: 0, rotYDeg: 0 },
        { geo: lanternGeo, x: -4.20, y: 2.24, z: 0, rotYDeg: 180 },
        { geo: buildCoralGeometry(false), x: 3.82, y: 0.63, z: 2.256, rotYDeg: -30, scale: 1.08 },
        { geo: buildCoralGeometry(true), x: -3.82, y: 0.63, z: 2.256, rotYDeg: 20, scale: 1.08 },
    ]);
    const beforeColors = rawBay.colors.slice();
    const bakedBay = bakeTunnelBayLighting(rawBay, { bayLen: 4.7, coralZ: 2.256, leftCoralRose: false });
    const bayVerts = bakedBay.positions.length / 3;
    assert.ok(bayVerts < 36000, `baked tunnel bay should stay well within mobile vertex budget, got ${bayVerts}`);

    let warmLiftCount = 0;
    for (let i = 0; i < bakedBay.colors.length; i += 4) {
        for (let ch = 0; ch < 4; ch++) {
            const v = bakedBay.colors[i + ch];
            assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `bay vertex color out of range: ${v}`);
        }
        if (bakedBay.colors[i] > beforeColors[i] + 0.03) warmLiftCount++;
    }
    assert.ok(warmLiftCount > 200, `lantern baking should warmly illuminate surrounding masonry, got ${warmLiftCount} verts`);

    const roadRow = buildRoadSegGeometry();
    const platSeg = buildPlatformSegGeometry();
    const roadChunk = bakeRoadChunkLighting(mergeVoxelGeometries([
        { geo: roadRow, x: 0, y: 0, z: 0, rotYDeg: 0 },
        { geo: platSeg, x: 3.28, y: 0.06, z: 0, rotYDeg: 0 },
        { geo: platSeg, x: -3.28, y: 0.06, z: 2.35, rotYDeg: 180 },
    ]));
    for (let i = 0; i < roadChunk.colors.length; i++) {
        const v = roadChunk.colors[i];
        assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `roadChunk color out of range: ${v}`);
    }

    const bitmaps = getCombatPixelBitmaps();
    for (const key of ['lampGlow', 'shadow', 'gateCurtain', 'energyBeam']) {
        const bmp = bitmaps[key];
        const alphas = new Set();
        for (let i = 3; i < bmp.data.length; i += 4) alphas.add(bmp.data[i]);
        assert.ok(alphas.size >= 12, `${key} should have smooth multi-step alpha falloff, got ${alphas.size} levels`);
    }
    for (const key of ['roadDetail', 'stoneDetail']) {
        const bmp = bitmaps[key];
        assert.equal(bmp.width, 128, `${key} width should be 128`);
        assert.equal(bmp.height, 128, `${key} height should be 128`);
    }
});

test('3-color tunnel themes (blue, red, yellow) build distinct, valid, budget-safe voxel scenes and ceilings', () => {
    const {
        TUNNEL_THEME_IDS,
        buildArchBayGeometry, buildWallBayGeometry, buildWallLanternGeometry,
        buildPlatformSegGeometry, buildRoadSegGeometry, buildThemePropGeometry,
        buildExitGateGeometry, mergeVoxelGeometries,
        bakeTunnelBayLighting, bakeRoadChunkLighting,
    } = require('../assets/scripts/render3d/voxel/index.ts');
    const { getCombatPixelBitmaps } = require('../assets/scripts/render3d/CombatPixelArt.ts');

    assert.deepEqual([...TUNNEL_THEME_IDS], ['blue', 'red', 'yellow']);

    const avgVertexRgb = (geo) => {
        let r = 0, g = 0, b = 0;
        const n = geo.colors.length / 4;
        for (let i = 0; i < geo.colors.length; i += 4) {
            r += geo.colors[i];
            g += geo.colors[i + 1];
            b += geo.colors[i + 2];
        }
        return [r / n, g / n, b / n];
    };

    const avgBitmapRgb = (bmp) => {
        let r = 0, g = 0, b = 0;
        const n = bmp.width * bmp.height;
        for (let i = 0; i < bmp.data.length; i += 4) {
            r += bmp.data[i];
            g += bmp.data[i + 1];
            b += bmp.data[i + 2];
        }
        return [r / n, g / n, b / n];
    };

    for (const theme of TUNNEL_THEME_IDS) {
        const archGeo = buildArchBayGeometry(theme);
        const wallGeo = buildWallBayGeometry(theme);
        const lanternGeo = buildWallLanternGeometry(theme);
        const platGeo = buildPlatformSegGeometry(theme);
        const roadGeo = buildRoadSegGeometry(theme);
        const propA = buildThemePropGeometry(theme, false);
        const propB = buildThemePropGeometry(theme, true);
        const exitGeo = buildExitGateGeometry(theme);

        assert.ok(roadGeo.faceCount < 700, `${theme} roadSeg should stay compact, got ${roadGeo.faceCount} faces`);
        assert.ok(lanternGeo.faceCount > 80 && lanternGeo.positions.length / 3 < 4000, `${theme} lantern faces=${lanternGeo.faceCount}`);
        assert.ok(propA.faceCount > 60 && propB.faceCount > 60, `${theme} props should have detailed geometry`);
        assert.ok(exitGeo.faceCount > 100 && exitGeo.positions.length / 3 < 65535, `${theme} exitGate valid`);

        const rawBay = mergeVoxelGeometries([
            { geo: wallGeo, x: 4.95, y: 0, z: 0, rotYDeg: 0 },
            { geo: wallGeo, x: -4.95, y: 0, z: 4.7, rotYDeg: 180 },
            { geo: archGeo, x: 0, y: 0, z: 0, rotYDeg: 0 },
            { geo: lanternGeo, x: 4.20, y: 2.24, z: 0, rotYDeg: 0 },
            { geo: lanternGeo, x: -4.20, y: 2.24, z: 0, rotYDeg: 180 },
            { geo: propA, x: 3.82, y: 0.63, z: 2.256, rotYDeg: -30, scale: 1.08 },
            { geo: propB, x: -3.82, y: 0.63, z: 2.256, rotYDeg: 20, scale: 1.08 },
        ]);
        const beforeColors = rawBay.colors.slice();
        const bakedBay = bakeTunnelBayLighting(rawBay, { bayLen: 4.7, coralZ: 2.256, leftCoralRose: false, theme });
        const bayVerts = bakedBay.positions.length / 3;
        assert.ok(bayVerts < 36000, `${theme} baked bay should stay within mobile vertex budget, got ${bayVerts}`);

        let warmLiftCount = 0;
        for (let i = 0; i < bakedBay.colors.length; i += 4) {
            for (let ch = 0; ch < 4; ch++) {
                const v = bakedBay.colors[i + ch];
                assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `${theme} bay color out of range: ${v}`);
            }
            if (bakedBay.colors[i] > beforeColors[i] + 0.03) warmLiftCount++;
        }
        assert.ok(warmLiftCount > 200, `${theme} lantern bake should warmly light masonry, got ${warmLiftCount}`);

        const roadChunk = bakeRoadChunkLighting(mergeVoxelGeometries([
            { geo: roadGeo, x: 0, y: 0, z: 0, rotYDeg: 0 },
            { geo: platGeo, x: 3.28, y: 0.06, z: 0, rotYDeg: 0 },
            { geo: platGeo, x: -3.28, y: 0.06, z: 2.35, rotYDeg: 180 },
        ]), theme);
        for (let i = 0; i < roadChunk.colors.length; i++) {
            const v = roadChunk.colors[i];
            assert.ok(Number.isFinite(v) && v >= 0 && v <= 1, `${theme} roadChunk color out of range: ${v}`);
        }

        const [avgR, avgG, avgB] = avgVertexRgb(bakedBay);
        if (theme === 'blue') {
            assert.ok(avgB > avgR * 1.15, `blue bay should skew cool blue (r=${avgR.toFixed(3)}, b=${avgB.toFixed(3)})`);
        } else if (theme === 'red') {
            assert.ok(avgR > avgG * 1.35 && avgR > avgB * 1.35, `red bay should skew volcanic red (r=${avgR.toFixed(3)}, g=${avgG.toFixed(3)}, b=${avgB.toFixed(3)})`);
        } else if (theme === 'yellow') {
            assert.ok(avgR > avgB * 1.6 && avgG > avgB * 1.3, `yellow bay should skew warm gold (r=${avgR.toFixed(3)}, g=${avgG.toFixed(3)}, b=${avgB.toFixed(3)})`);
        }
    }

    const bitmaps = getCombatPixelBitmaps();
    const [bR, , bB] = avgBitmapRgb(bitmaps.tunnelCeiling);
    const [rR, rG, rB] = avgBitmapRgb(bitmaps.tunnelCeilingRed);
    const [yR, yG, yB] = avgBitmapRgb(bitmaps.tunnelCeilingYellow);
    assert.ok(bB > bR * 1.5, 'blue ceiling should be cool blue');
    assert.ok(rR > rG * 1.5 && rR > rB * 1.5, 'red ceiling should be crimson-basalt');
    assert.ok(yR > yB * 1.8 && yG > yB * 1.4, 'yellow ceiling should be warm sandstone gold');
});




