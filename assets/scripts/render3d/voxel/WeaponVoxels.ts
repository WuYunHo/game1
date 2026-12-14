import { VoxelGrid, fillEllipsoid, type VoxelGeometryData } from './VoxelGrid';

/**
 * V6 High-Detail 3D Voxel Meme Weapons built directly from the V6 weapon sprites
 * (`assets/resources/art/weapon-*.png`) at V = 0.026 m.
 * Convention: muzzle points toward -X, buttstock toward +X, grounded at minPos.y = 0.
 */

const V_WP = 0.026;

/**
 * V6 Weapon 1: 「不烧心」 (`weapon-bushaoxin.png`)
 * Hollow triangular navy-and-silver stock, brass-rimmed blue pressure gauge with needle,
 * chunky glowing ice-cyan cylindrical coolant tank on twin mounts, crisp white ribbed shrouds,
 * compact white forward foregrip, and a bold glowing 4-blade X-shaped cyan frost-crystal muzzle.
 */
export function buildBushaoxinWeaponGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const NAVY_DARK = '#121d36';
    const NAVY = '#1c3054';
    const NAVY_HI = '#2d4b7d';
    const SILVER_DARK = '#7c92ad';
    const SILVER = '#c8d9eb';
    const WHITE = '#f0f7ff';
    const BRASS = '#c9974c';
    const BRASS_HI = '#f0c678';

    // 1. Hollow triangular navy & silver buttstock (x = +13..+27, y = 2..16)
    for (let x = 13; x <= 27; x++) {
        const t = (x - 13) / 14;
        const yBot = Math.round(9 - t * 7);
        const yTop = Math.round(15 + t * 1);
        for (let y = yBot; y <= yTop; y++) {
            const isHole = x >= 17 && x <= 23 && y >= yBot + 3 && y <= yTop - 3;
            if (isHole) continue;
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && (y === yBot || y === yTop)) continue;
                const col = x >= 26
                    ? SILVER_DARK
                    : x === 25
                        ? WHITE
                        : y >= yTop - 1
                            ? NAVY_HI
                            : x === 13 || x === 14
                                ? SILVER
                                : NAVY;
                g.set(x, y, z, col);
            }
        }
    }

    // 2. Angled pistol grip grounded at y = 0 + trigger guard + white ribbed forward foregrip (x = -7..+12)
    for (let y = 0; y <= 10; y++) {
        const shift = Math.floor((10 - y) * 0.34);
        for (let x = 6 + shift; x <= 10 + shift; x++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && (x === 6 + shift || x === 10 + shift)) continue;
                const frontTrim = x === 6 + shift || y <= 1;
                g.set(x, y, z, frontTrim ? WHITE : y <= 3 ? SILVER : NAVY);
            }
        }
    }
    // Trigger loop & trigger
    for (let x = 2; x <= 7; x++) g.set(x, 5, 0, SILVER);
    g.fillBox(2, 6, 0, 2, 9, 0, SILVER);
    g.fillBox(5, 7, 0, 5, 9, 0, NAVY_HI);

    // Compact white ribbed forward foregrip / mag (x = -6..-1, y = 4..10)
    for (let x = -6; x <= -1; x++) {
        for (let y = 4; y <= 10; y++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && (x === -6 || x === -1)) continue;
                const rib = y % 2 === 0;
                g.set(x, y, z, rib ? WHITE : SILVER_DARK);
            }
        }
    }

    // 3. Sleek navy-and-white receiver & barrel body (x = -21..+12, y = 10..19, z = -3..+3)
    for (let x = -21; x <= 12; x++) {
        for (let y = 10; y <= 19; y++) {
            for (let z = -3; z <= 3; z++) {
                if (Math.abs(z) === 3 && (y <= 10 || y >= 19)) continue;
                const upperWhite = x >= -8 && y >= 14;
                const col = upperWhite
                    ? (y >= 18 ? WHITE : SILVER)
                    : y <= 11
                        ? NAVY_DARK
                        : y >= 17
                            ? NAVY_HI
                            : NAVY;
                g.set(x, y, z, col);
            }
        }
    }

    // Round brass-rimmed ice-blue pressure gauge dial on both flanks (x = -1..+4, y = 11..17, z = ±4)
    for (const side of [-1, 1] as const) {
        const cx = 1.5;
        const cy = 14.0;
        for (let x = -2; x <= 5; x++) {
            for (let y = 10; y <= 18; y++) {
                const d = Math.hypot(x - cx, y - cy);
                if (d > 3.5) continue;
                const isRim = d >= 2.4;
                const isNeedle = !isRim && Math.abs((x - cx) - (y - cy)) <= 0.65 && x <= cx + 1.2 && y <= cy + 1.2;
                const col = isRim
                    ? (y >= cy ? BRASS_HI : BRASS)
                    : isNeedle
                        ? '#101b30'
                        : y >= cy + 1
                            ? '#a8f4ff'
                            : '#2cb8ff';
                g.set(x, y, side * 4, col, !isRim && !isNeedle);
            }
        }
    }

    // 4. Crisp white ribbed top radiator & chunky ribbed under-barrel shroud (x = -20..-8)
    for (let x = -20; x <= -8; x++) {
        const rib = Math.abs(x) % 3 !== 0;
        for (let z = -3; z <= 3; z++) {
            if (Math.abs(z) === 3 && !rib) continue;
            // Top fins
            if (Math.abs(z) <= 2) {
                g.set(x, 20, z, rib ? WHITE : SILVER_DARK);
                if (rib && Math.abs(z) <= 1) g.set(x, 21, z, WHITE);
            }
            // Chunky ribbed bottom handguard
            g.set(x, 9, z, rib ? SILVER : SILVER_DARK);
            if (Math.abs(z) <= 2) g.set(x, 8, z, rib ? WHITE : SILVER_DARK);
            if (rib && Math.abs(z) <= 1) g.set(x, 7, z, SILVER);
        }
    }

    // 5. Chunky glowing ice-cyan cylindrical coolant tank on twin brackets (x = -7..+10, y = 21..29, z = -4..+4)
    for (const bx of [-4, 6]) {
        g.fillBox(bx, 19, -2, bx + 2, 21, 2, NAVY_HI);
    }
    for (let x = -7; x <= 10; x++) {
        const isCap = x <= -5 || x >= 8;
        const isOuterCap = x === -7 || x === 10;
        for (let y = 21; y <= 29; y++) {
            for (let z = -4; z <= 4; z++) {
                const dy = y - 25.0;
                const r2 = dy * dy + z * z;
                if (r2 > (isOuterCap ? 11.5 : 16.5)) continue;
                if (isCap) {
                    const col = isOuterCap ? SILVER_DARK : y >= 27 ? WHITE : SILVER;
                    g.set(x, y, z, col);
                } else {
                    const isSpec = y >= 27 && z <= 0 && r2 > 8.5;
                    const col = isSpec ? '#e6ffff' : y >= 25 ? '#66f2ff' : '#24c0f5';
                    g.set(x, y, z, col, true);
                }
            }
        }
    }

    // 6. Bold glowing 4-blade X-shaped frost-crystal muzzle at -X (x = -29..-21, y = 7..22)
    g.fillBox(-23, 13, -2, -21, 16, 2, '#5ce6ff', true);
    for (let step = 0; step <= 6; step++) {
        const mx = -23 - Math.round(step * 0.9);
        for (const sy of [-1, 1] as const) {
            const my = 14.5 + sy * (step + 1.5);
            for (let dy = -1; dy <= 1; dy++) {
                for (let z = -1; z <= 1; z++) {
                    if (step >= 5 && (Math.abs(dy) === 1 || Math.abs(z) === 1)) continue;
                    const core = dy === 0 && z === 0;
                    const col = step >= 5 || core ? '#d8ffff' : '#3cd4ff';
                    g.set(mx, Math.round(my + dy), z, col, true);
                }
            }
            // Cross blade along Z for rich 3D volume
            const mz = sy * Math.min(4, Math.floor(step * 0.65) + 1);
            g.set(mx, 14, mz, step >= 4 ? '#d8ffff' : '#40d8ff', true);
            g.set(mx, 15, mz, step >= 4 ? '#d8ffff' : '#40d8ff', true);
        }
    }

    return g.buildAtResolution(resolutionScale, V_WP, V_WP, V_WP, 0, -0.5, 0, true);
}

/**
 * V6 Weapon 2: 「烧心」 (`weapon-shaoxin.png`)
 * Crimson-and-gold shotgun stock with trigger loop & hammer, massive ornate gold-framed glowing
 * lava-orange heart core on receiver, twin chunky dark-gunmetal barrels with 6 glowing flame slits
 * & hollow bores, and crimson-and-gold ribbed pump forend underneath.
 */
export function buildShaoxinWeaponGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const CRIMSON_DARK = '#661420';
    const CRIMSON = '#b8212e';
    const CRIMSON_HI = '#e03642';
    const IRON_DARK = '#252836';
    const IRON = '#43495e';
    const IRON_HI = '#68718c';
    const GOLD = '#f5be3d';
    const GOLD_HI = '#ffe985';
    const GOLD_DARK = '#b0781e';

    // 1. Crimson & gold-inlaid shotgun stock grounded at y = 0 + steel trigger guard & hammer (x = +9..+26)
    for (let x = 11; x <= 26; x++) {
        const t = (x - 11) / 15;
        const yBot = Math.round(8 - t * 8);
        const yTop = Math.round(15 - t * 3);
        for (let y = yBot; y <= yTop; y++) {
            for (let z = -3; z <= 3; z++) {
                if (Math.abs(z) === 3 && (y <= yBot + 1 || y >= yTop - 1)) continue;
                const isButt = x >= 25;
                const isGoldBand = x === 12 || (x === 19 && y >= yBot + 2) || y === yBot + 1 && x >= 17;
                const col = isButt
                    ? IRON_DARK
                    : isGoldBand
                        ? GOLD
                        : y >= yTop - 1
                            ? CRIMSON_HI
                            : y <= yBot + 2
                                ? CRIMSON_DARK
                                : CRIMSON;
                g.set(x, y, z, col);
            }
        }
    }
    // Steel breech wrist, cocking hammer & trigger guard (x = +6..+12)
    g.fillBox(8, 8, -2, 12, 16, 2, IRON);
    g.fillBox(11, 17, -1, 13, 19, 1, IRON_HI); // hammer
    for (let x = 5; x <= 11; x++) g.set(x, 5, 0, IRON_HI);
    g.fillBox(5, 6, 0, 5, 8, 0, IRON_HI);
    g.fillBox(11, 6, 0, 11, 8, 0, IRON_HI);
    g.set(8, 7, 0, GOLD);

    // 2. Ornate crimson-and-gold receiver housing giant glowing molten heart core (x = -4..+9, y = 8..21, z = -4..+4)
    for (let x = -4; x <= 9; x++) {
        for (let y = 8; y <= 21; y++) {
            for (let z = -4; z <= 4; z++) {
                if (Math.abs(z) === 4 && (y <= 9 || y >= 20 || x <= -3 || x >= 8)) continue;
                const isGoldFrame = y === 21 || y === 8 || x === -4 || x === 9;
                const col = isGoldFrame ? (y >= 16 ? GOLD_HI : GOLD) : y >= 17 ? CRIMSON_HI : y <= 10 ? CRIMSON_DARK : CRIMSON;
                g.set(x, y, z, col);
            }
        }
    }
    // Sculpted ornate gold-framed molten lava heart protruding boldly on both flanks (x = -2..+7, y = 10..20, z = ±5)
    const heartCenterX = 2.5;
    const heartCenterY = 14.8;
    for (const side of [-1, 1] as const) {
        for (let x = -3; x <= 8; x++) {
            for (let y = 9; y <= 21; y++) {
                const hx = (x - heartCenterX) / 4.2;
                const hy = (y - heartCenterY) / 4.2;
                // Classic implicit heart curve: (hx^2 + hy^2 - 1)^3 - hx^2 * hy^3 <= 0
                const v = Math.pow(hx * hx + hy * hy - 0.88, 3) - hx * hx * hy * hy * hy * 1.15;
                if (v > 0.22) continue;
                const isGoldRim = v > -0.18;
                const isSpec = !isGoldRim && hx > 0.12 && hy > 0.12 && hx < 0.62 && hy < 0.62;
                const col = isGoldRim
                    ? (hy > 0 ? GOLD_HI : GOLD_DARK)
                    : isSpec
                        ? '#fff5a3'
                        : hy > -0.1
                            ? '#ff7a26'
                            : '#ff481a';
                g.set(x, y, side * 5, col, !isGoldRim);
            }
        }
    }

    // 3. Massive twin dark-gunmetal shotgun barrels with 6 glowing flame vents & hollow muzzles (x = -28..-5, y = 10..21)
    for (let x = -28; x <= -5; x++) {
        const isMuzzle = x <= -26;
        const isVent = (x >= -24 && x <= -21) || (x >= -17 && x <= -14) || (x >= -10 && x <= -7);
        for (const bz of [-2.8, 2.8]) {
            for (let y = 10; y <= 21; y++) {
                for (let z = -6; z <= 6; z++) {
                    const dy = y - 15.5;
                    const dz = z - bz;
                    const r = Math.hypot(dy, dz);
                    if (r > 3.2) continue;
                    // Deep hollow bore at front muzzle
                    if (isMuzzle && r <= 1.75) {
                        if (x === -26) g.set(x, y, z, '#161722');
                        continue;
                    }
                    const outerFlank = Math.abs(z) >= 5;
                    const flameSlot = isVent && outerFlank && Math.abs(dy) <= 1.6;
                    if (flameSlot) {
                        const core = Math.abs(dy) <= 0.6;
                        g.set(x, y, z, core ? '#ffe466' : '#ff551a', true);
                    } else {
                        const col = y >= 18 ? IRON_HI : y <= 11 ? IRON_DARK : IRON;
                        g.set(x, y, z, col);
                    }
                }
            }
        }
        // Center barrel bridge & top iron sight bead at muzzle
        g.fillBox(x, 12, 0, x, 19, 0, x <= -24 ? IRON_HI : IRON_DARK);
    }
    g.fillBox(-26, 20, -1, -24, 22, 1, IRON_HI);

    // 4. Chunky crimson-and-gold ribbed pump forend underneath barrels (x = -22..-8, y = 5..10, z = -3..+3)
    for (let x = -22; x <= -8; x++) {
        const isGoldEnd = x <= -21 || x >= -9;
        const isRib = Math.abs(x) % 2 === 0;
        for (let y = 5; y <= 10; y++) {
            for (let z = -3; z <= 3; z++) {
                if (Math.abs(z) === 3 && (y === 5 || y === 10)) continue;
                const col = isGoldEnd
                    ? (y >= 8 ? GOLD_HI : GOLD)
                    : y >= 9
                        ? GOLD
                        : isRib
                            ? CRIMSON_HI
                            : CRIMSON_DARK;
                g.set(x, y, z, col);
            }
        }
    }

    return g.buildAtResolution(resolutionScale, V_WP, V_WP, V_WP, 0, -0.5, 0, true);
}

/**
 * V6 Weapon 3: 「夯爆」 (`weapon-hangbao.png`)
 * Compact chunky obsidian siege mortar/ram-cannon, flared dark breech stock, bright golden-yellow
 * underslung fuel drum grounded at y = 0, bolted royal-gold barrel clamp collar, and a MASSIVE
 * gleaming octagonal golden battering-ram muzzle collar with deep dark bore.
 */
export function buildHangbaoWeaponGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const STEEL_DARK = '#1b1d2b';
    const STEEL = '#34384f';
    const STEEL_HI = '#555c7a';
    const GOLD_DARK = '#bd7b16';
    const GOLD = '#f5b82e';
    const GOLD_HI = '#ffea80';

    // 1. Flared obsidian rear breech stock (x = +15..+24, y = 4..18)
    for (let x = 15; x <= 24; x++) {
        const t = (x - 15) / 9;
        const yBot = Math.round(9 - t * 5);
        const yTop = Math.round(15 + t * 3);
        for (let y = yBot; y <= yTop; y++) {
            for (let z = -3; z <= 3; z++) {
                if (Math.abs(z) === 3 && (y <= yBot + 1 || y >= yTop - 1)) continue;
                const col = x >= 23 ? STEEL_HI : y >= yTop - 1 ? STEEL_HI : y <= yBot + 1 ? STEEL_DARK : STEEL;
                g.set(x, y, z, col);
            }
        }
    }

    // 2. Underslung bright golden-yellow pressurized fuel drum grounded cleanly at y = 0 (x = -4..+11, y = 0..9, z = -4..+4)
    for (let x = -4; x <= 11; x++) {
        const isStrap = x === -1 || x === 8;
        const isCap = x <= -3 || x >= 10;
        for (let y = 0; y <= 9; y++) {
            for (let z = -4; z <= 4; z++) {
                const dy = y - 4.3;
                const r2 = dy * dy + z * z;
                if (r2 > (isCap ? 15.5 : 19.5)) continue;
                const col = isStrap
                    ? STEEL_DARK
                    : isCap
                        ? GOLD_DARK
                        : y >= 6
                            ? GOLD_HI
                            : y >= 2
                                ? GOLD
                                : GOLD_DARK;
                g.set(x, y, z, col);
            }
        }
    }
    // Forward under-barrel iron support grip (x = -12..-6, y = 5..10)
    g.fillBox(-12, 5, -2, -6, 10, 2, STEEL_DARK);
    g.fillBox(-12, 5, -2, -10, 8, 2, STEEL_HI);

    // 3. Heavy chunky obsidian mortar body with golden clamp collar & rivets (x = -15..+15, y = 9..24, z = -5..+5)
    for (let x = -15; x <= 15; x++) {
        const isGoldCollar = x >= -3 && x <= 2;
        const isRearBand = x >= 11 && x <= 13;
        for (let y = 9; y <= 24; y++) {
            for (let z = -5; z <= 5; z++) {
                const dy = y - 16.5;
                const r2 = (dy / 7.8) ** 2 + (z / 5.4) ** 2;
                if (r2 > 1.05) continue;
                const isRivet = !isGoldCollar && (x === 6 || x === -9) && (y === 12 || y === 21) && Math.abs(z) >= 4;
                const col = isGoldCollar
                    ? (y >= 20 ? GOLD_HI : y <= 11 ? GOLD_DARK : GOLD)
                    : isRearBand && (y >= 21 || Math.abs(z) >= 4)
                        ? GOLD
                        : isRivet
                            ? GOLD_HI
                            : y >= 21
                                ? STEEL_HI
                                : y <= 11
                                    ? STEEL_DARK
                                    : STEEL;
                g.set(x, y, z, col);
            }
        }
    }
    // Side brass mounting bolts on receiver
    for (const side of [-1, 1] as const) {
        g.fillBox(4, 13, side * 6, 6, 15, side * 6, GOLD_HI);
        g.fillBox(-1, 19, side * 6, 1, 21, side * 6, GOLD_HI);
    }

    // 4. MASSIVE gleaming octagonal golden battering-ram muzzle collar at -X (x = -27..-15, y = 5..28, z = -8..+8)
    for (let x = -27; x <= -15; x++) {
        for (let y = 5; y <= 28; y++) {
            for (let z = -8; z <= 8; z++) {
                const dy = y - 16.5;
                const ady = Math.abs(dy);
                const az = Math.abs(z);
                // Crisp wide octagonal outer silhouette
                if (ady > 11.2 || az > 7.8 || ady + az > 15.8) continue;
                const inBore = ady <= 5.8 && az <= 4.4 && ady + az <= 8.5;
                if (inBore) {
                    if (x >= -19) {
                        // Deep glossy dark cannon interior with metallic glint
                        const isGlint = x === -19 && dy >= 2.5 && z <= -1 && dy <= 4.8;
                        g.set(x, y, z, isGlint ? '#c8d4eb' : '#141624');
                    }
                    continue;
                }
                const isBevel = x === -27 || x === -15 || ady >= 9.5 || az >= 7;
                const col = dy >= 5 && isBevel
                    ? GOLD_HI
                    : dy <= -5
                        ? GOLD_DARK
                        : isBevel
                            ? '#ffd44d'
                            : GOLD;
                g.set(x, y, z, col);
            }
        }
    }

    return g.buildAtResolution(resolutionScale, V_WP, V_WP, V_WP, 0, -0.5, 0, true);
}

/**
 * V6 Weapon 4: 「红温」 (`weapon-hongwen.png`)
 * Crimson rear D-handle, crimson steam motor wrapped in 3 copper coils, twin brass exhaust chimneys,
 * brass-rimmed red pressure dial with needle, underslung crimson-and-brass drum grounded at y = 0,
 * wide brass rotary clamp rings, and 4 fat rotary barrels glowing from bronze to neon red-hot pink!
 */
export function buildHongwenWeaponGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const RED_DARK = '#701126';
    const RED = '#c41d3c';
    const RED_HI = '#f03a5b';
    const BRASS_DARK = '#995b22';
    const BRASS = '#d98f3d';
    const BRASS_HI = '#ffc978';
    const BRONZE = '#705048';
    const BRONZE_HI = '#966d62';

    // 1. Rear crimson D-ring spade handle (x = +17..+26, y = 5..19)
    for (let x = 17; x <= 26; x++) {
        for (let y = 5; y <= 19; y++) {
            const isHole = x >= 20 && x <= 23 && y >= 8 && y <= 16;
            if (isHole) continue;
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && (y === 5 || y === 19 || x === 26)) continue;
                g.set(x, y, z, x >= 24 || y >= 18 ? RED_HI : y <= 6 ? RED_DARK : RED);
            }
        }
    }

    // 2. Underslung crimson-and-brass pressurized drum grounded cleanly at y = 0 (x = -4..+11, y = 0..9, z = -4..+4)
    for (let x = -4; x <= 11; x++) {
        const isBrass = x <= -1 || x >= 8;
        for (let y = 0; y <= 9; y++) {
            for (let z = -4; z <= 4; z++) {
                const dy = y - 4.2;
                if (dy * dy + z * z > 18.5) continue;
                const col = isBrass
                    ? (y >= 6 ? BRASS_HI : y <= 2 ? BRASS_DARK : BRASS)
                    : (y >= 6 ? RED_HI : y <= 2 ? RED_DARK : RED);
                g.set(x, y, z, col);
            }
        }
    }

    // 3. Fat crimson cylindrical motor body wrapped in 3 copper coils & wide front brass collar (x = -3..+17, y = 9..23)
    for (let x = -3; x <= 17; x++) {
        const isFrontCollar = x <= 2;
        const isCoil = x === 14 || x === 11 || x === 8;
        for (let y = 9; y <= 23; y++) {
            for (let z = -5; z <= 5; z++) {
                const dy = y - 16.0;
                const r2 = dy * dy + z * z;
                const maxR2 = isFrontCollar ? 38.0 : isCoil ? 34.0 : 28.0;
                if (r2 > maxR2) continue;
                if (isFrontCollar) {
                    g.set(x, y, z, y >= 19 ? BRASS_HI : y <= 12 ? BRASS_DARK : BRASS);
                } else if (isCoil && r2 > 22.0) {
                    g.set(x, y, z, y >= 18 ? BRASS_HI : y <= 13 ? BRASS_DARK : BRASS);
                } else {
                    g.set(x, y, z, y >= 19 ? RED_HI : y <= 12 ? RED_DARK : RED);
                }
            }
        }
    }
    // Round brass-rimmed red pressure dial with needle on both flanks (x = +2..+7, y = 12..18, z = ±6)
    for (const side of [-1, 1] as const) {
        const cx = 4.5;
        const cy = 15.0;
        for (let x = 1; x <= 8; x++) {
            for (let y = 11; y <= 19; y++) {
                const d = Math.hypot(x - cx, y - cy);
                if (d > 3.3) continue;
                const isRim = d >= 2.2;
                const isNeedle = !isRim && Math.abs((x - cx) + (y - cy)) <= 0.65 && y >= cy - 0.5;
                g.set(
                    x, y, side * 6,
                    isRim ? (y >= cy ? BRASS_HI : BRASS) : isNeedle ? '#1c0b12' : '#ff3868',
                    !isRim && !isNeedle,
                );
            }
        }
        // Brass side pipe bracket connecting drum to motor
        g.fillBox(4, 8, side * 5, 11, 10, side * 5, BRASS);
        g.fillBox(4, 10, side * 5, 6, 13, side * 5, BRASS_HI);
    }

    // 4. Twin gleaming brass steam exhaust chimneys on top (x = +5..+14, y = 22..31)
    for (const cx of [5, 11]) {
        for (let y = 22; y <= 30; y++) {
            const isCap = y >= 28;
            const rad = isCap ? 2.4 : 1.7;
            for (let dx = -3; dx <= 3; dx++) {
                for (let z = -3; z <= 3; z++) {
                    const r = Math.hypot(dx, z);
                    if (r > rad) continue;
                    if (y === 30 && r <= 1.0) continue; // open exhaust bore
                    g.set(cx + dx, y, z, isCap ? BRASS_HI : z < 0 ? BRASS : BRASS_DARK);
                }
            }
        }
    }

    // 5. Four fat rotary barrels with brass front clamp collar & glowing red-hot neon pink tips (x = -28..-4)
    const barrelCenters: readonly (readonly [number, number])[] = [
        [19.2, -2.6], [19.2, 2.6], [12.8, -2.6], [12.8, 2.6],
    ];
    for (let x = -28; x <= -4; x++) {
        const isClamp = x >= -16 && x <= -13;
        const isRedHot = x <= -17;
        if (isClamp) {
            for (let y = 9; y <= 23; y++) {
                for (let z = -6; z <= 6; z++) {
                    const dy = y - 16.0;
                    if (dy * dy + z * z > 42.0) continue;
                    g.set(x, y, z, y >= 19 ? BRASS_HI : y <= 12 ? BRASS_DARK : BRASS);
                }
            }
            continue;
        }
        for (const [by, bz] of barrelCenters) {
            for (let y = Math.floor(by - 3); y <= Math.ceil(by + 3); y++) {
                for (let z = Math.floor(bz - 3); z <= Math.ceil(bz + 3); z++) {
                    const r = Math.hypot(y - by, z - bz);
                    if (r > 2.35) continue;
                    if (x <= -26 && r <= 1.1) continue; // glowing hollow barrel bores!
                    if (isRedHot) {
                        const col = x <= -24 ? '#ff9cba' : x <= -20 ? '#ff4070' : '#d61e4a';
                        g.set(x, y, z, col, x <= -20);
                    } else {
                        g.set(x, y, z, y >= by + 1 ? BRONZE_HI : BRONZE);
                    }
                }
            }
        }
    }

    return g.buildAtResolution(resolutionScale, V_WP, V_WP, V_WP, 0, -0.5, 0, true);
}

/**
 * V6 Weapon 5: 「大结果」 (`weapon-dajieguo.png`)
 * Royal-violet & pearl-white contoured rifle stock & accelerator body, swept sculpted golden
 * 3-feather angel wings + regal mini golden crown atop comb, symmetrical royal-violet split
 * railgun prongs lined with bold golden U-brackets, and a large glowing cyan-rimmed violet plasma orb!
 */
export function buildDajieguoWeaponGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    const PURPLE_DARK = '#2a1252';
    const PURPLE = '#5426a3';
    const PURPLE_HI = '#7d44d6';
    const PEARL = '#f2edff';
    const PEARL_SHADE = '#cfc5e8';
    const GOLD_DARK = '#bd841c';
    const GOLD = '#f5be3d';
    const GOLD_HI = '#ffef96';

    // 1. Royal-violet & pearl-white stock + angled grip grounded at y = 0 + trigger guard (x = +5..+27)
    for (let x = 13; x <= 27; x++) {
        const t = (x - 13) / 14;
        const yBot = Math.round(7 - t * 6);
        const yTop = Math.round(16 - t * 4);
        for (let y = yBot; y <= yTop; y++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && (y === yBot || y === yTop)) continue;
                const isPearlRidge = y >= yTop - 2 && x <= 23;
                const col = x >= 26 ? PURPLE_HI : isPearlRidge ? PEARL : y <= yBot + 1 ? PURPLE_DARK : PURPLE;
                g.set(x, y, z, col);
            }
        }
    }
    for (let y = 0; y <= 10; y++) {
        const shift = Math.floor((10 - y) * 0.34);
        for (let x = 7 + shift; x <= 11 + shift; x++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && (x === 7 + shift || x === 11 + shift)) continue;
                g.set(x, y, z, y <= 1 ? GOLD : x === 7 + shift ? PURPLE_HI : PURPLE_DARK);
            }
        }
    }
    // Purple trigger guard & golden trigger
    for (let x = 3; x <= 8; x++) g.set(x, 5, 0, PURPLE_HI);
    g.fillBox(3, 6, 0, 3, 9, 0, PURPLE_HI);
    g.fillBox(6, 7, 0, 6, 9, 0, GOLD_HI);

    // 2. Pearl-white & deep-royal-violet accelerator receiver (x = -6..+13, y = 8..22, z = -3..+3)
    for (let x = -6; x <= 13; x++) {
        for (let y = 8; y <= 22; y++) {
            for (let z = -3; z <= 3; z++) {
                if (Math.abs(z) === 3 && (y <= 9 || y >= 21)) continue;
                const isCenterRail = y >= 13 && y <= 17;
                const isPearlPanel = !isCenterRail && x >= -3 && x <= 9 && (y >= 18 || y <= 12);
                const col = isCenterRail
                    ? (y === 15 ? PURPLE_HI : PURPLE)
                    : isPearlPanel
                        ? (z === 0 || y >= 20 ? PEARL : PEARL_SHADE)
                        : PURPLE_DARK;
                g.set(x, y, z, col);
            }
        }
    }

    // 3. Sculpted sweeping 3-feather golden angel wings flanking receiver + regal mini golden crown!
    const drawFeather = (x0: number, y0: number, x1: number, y1: number, zBase: number, thick: number) => {
        const steps = 16;
        for (let s = 0; s <= steps; s++) {
            const u = s / steps;
            const wx = x0 + (x1 - x0) * u;
            const wy = y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * 1.4;
            const rad = thick * (1 - u * 0.55);
            for (const side of [-1, 1] as const) {
                fillEllipsoid(g, wx, wy, side * (zBase + u * 1.2), rad, rad * 0.85, 1.1, (_x, y) => (
                    u > 0.65 || y > wy ? GOLD_HI : u < 0.25 ? GOLD_DARK : GOLD
                ));
            }
        }
    };
    drawFeather(4, 15, 22, 23, 3.6, 2.2); // sweeping upper wing plume
    drawFeather(5, 13, 19, 17, 3.8, 1.9); // mid feather
    drawFeather(6, 11, 15, 12, 3.8, 1.6); // lower feather

    // Regal 3-prong mini golden crown sitting proudly atop pearl comb (x = +6..+14, y = 22..29)
    for (let x = 6; x <= 14; x++) {
        for (let z = -2; z <= 2; z++) {
            g.set(x, 22, z, PURPLE_DARK);
            g.set(x, 23, z, GOLD);
            const isProng = x === 6 || x === 7 || x === 10 || x === 13 || x === 14;
            if (isProng && Math.abs(z) <= 1) {
                const maxY = x === 10 ? 29 : 27;
                for (let y = 24; y <= maxY; y++) {
                    g.set(x, y, z, y >= maxY - 1 ? GOLD_HI : GOLD, y === maxY);
                }
            }
        }
    }

    // 4. Bold symmetrical split-fork railgun prongs with thick inner golden U-brackets (x = -29..-6)
    for (let x = -29; x <= -6; x++) {
        const hookedTip = x <= -26;
        // Upper prong (y = 21..26, golden inner jaw & hooked tip down to y = 19)
        for (let y = hookedTip ? 19 : 21; y <= 26; y++) {
            for (let z = -3; z <= 3; z++) {
                if (Math.abs(z) === 3 && (y === 26 || y === 19)) continue;
                const isGoldBracket = y <= 22 || x <= -27 || (x >= -9 && y <= 23);
                const col = isGoldBracket
                    ? (y <= 21 || x === -29 ? GOLD_HI : GOLD)
                    : y >= 25
                        ? PURPLE_HI
                        : PURPLE;
                g.set(x, y, z, col);
            }
        }
        // Lower prong (y = 4..9, golden inner jaw & hooked tip up to y = 11)
        for (let y = 4; y <= (hookedTip ? 11 : 9); y++) {
            for (let z = -3; z <= 3; z++) {
                if (Math.abs(z) === 3 && (y === 4 || y === 11)) continue;
                const isGoldBracket = y >= 8 || x <= -27 || (x >= -9 && y >= 7);
                const col = isGoldBracket
                    ? (y >= 9 || x === -29 ? GOLD_HI : GOLD)
                    : y <= 5
                        ? PURPLE_DARK
                        : PURPLE;
                g.set(x, y, z, col);
            }
        }
    }
    // Golden U-yoke connecting upper & lower inner rails at breech of fork (x = -11..-8)
    g.fillBox(-10, 9, -2, -8, 21, 2, GOLD);
    g.fillBox(-10, 11, -3, -9, 19, 3, GOLD_HI);

    // 5. Large levitating glowing violet-magenta plasma orb ringed in electric cyan! (center x = -20, y = 15, z = 0)
    fillEllipsoid(g, -20.0, 15.0, 0, 4.9, 4.9, 4.9, (x, y, _z, nx, ny) => {
        const xyR2 = nx * nx + ny * ny;
        if (xyR2 > 0.64) return '#3ef2ff';
        if (x <= -21 && y >= 16 && x >= -23 && y <= 18) return '#ffffff';
        if (x >= -19 && y >= 17 && xyR2 < 0.56) return '#8cf8ff';
        return xyR2 < 0.28 ? '#f5baff' : '#be4dff';
    }, true);

    return g.buildAtResolution(resolutionScale, V_WP, V_WP, V_WP, 0, -0.5, 0, true);
}

/**
 * Build the 3D voxel model for any meme weapon id
 * ('bushaoxin' | 'shaoxin' | 'hangbao' | 'hongwen' | 'dajieguo').
 */
export function buildWeaponVoxelGeometry(weaponId: string, resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    switch (weaponId) {
        case 'shaoxin':
        case 'weapon-shaoxin':
            return buildShaoxinWeaponGeometry(resolutionScale);
        case 'hangbao':
        case 'weapon-hangbao':
            return buildHangbaoWeaponGeometry(resolutionScale);
        case 'hongwen':
        case 'weapon-hongwen':
            return buildHongwenWeaponGeometry(resolutionScale);
        case 'dajieguo':
        case 'weapon-dajieguo':
            return buildDajieguoWeaponGeometry(resolutionScale);
        case 'bushaoxin':
        case 'weapon-bushaoxin':
        default:
            return buildBushaoxinWeaponGeometry(resolutionScale);
    }
}
