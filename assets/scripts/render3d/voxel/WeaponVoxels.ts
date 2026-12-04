import { VoxelGrid, fillEllipsoid, type VoxelGeometryData } from './VoxelGrid';

export function buildBushaoxinWeaponGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Hollow triangle navy & silver buttstock (x = +8..+16, y = 1..10)
    for (let x = 8; x <= 16; x++) {
        const t = (x - 8) / 8;
        const yBot = Math.round(5 - t * 4);
        const yTop = Math.round(9 + t * 1);
        for (let y = yBot; y <= yTop; y++) {
            const isHole = x >= 11 && x <= 14 && y >= yBot + 2 && y <= yTop - 2;
            if (isHole) continue;
            for (let z = -1; z <= 1; z++) {
                const col = x === 16
                    ? '#8ca4bd'
                    : x === 15
                        ? '#dce8f5'
                        : y === yTop
                            ? '#35547a'
                            : '#1b2f4a';
                g.set(x, y, z, col);
            }
        }
    }
    // Silver stock collar (x = 7, y = 6..9)
    g.fillBox(7, 6, -1, 7, 9, 1, '#cfddea');

    // 2. Pistol grip (grounded at y = 0), trigger guard & compact silver mag (x = -2..+6)
    for (let y = 0; y <= 6; y++) {
        const shift = Math.floor((6 - y) * 0.35);
        for (let x = 4 + shift; x <= 6 + shift; x++) {
            for (let z = -1; z <= 1; z++) {
                const frontStrap = x === 4 + shift || y === 0;
                g.set(x, y, z, frontStrap ? '#cedce8' : '#1b2f4a');
            }
        }
    }
    // Trigger guard & trigger
    for (let x = 1; x <= 4; x++) g.set(x, 3, 0, '#bacbd9');
    g.set(1, 4, 0, '#bacbd9');
    g.set(1, 5, 0, '#bacbd9');
    g.set(3, 5, 0, '#456990');
    // Compact silver box magazine (x = -3..0, y = 2..6)
    for (let x = -3; x <= 0; x++) {
        for (let y = 2; y <= 6; y++) {
            for (let z = -1; z <= 1; z++) {
                const groove = y >= 4 && (x === -2 || x === 0) && Math.abs(z) === 1;
                g.set(x, y, z, groove ? '#6c849c' : '#dce8f5');
            }
        }
    }

    // 3. Receiver & barrel core (x = -13..+6, y = 6..11, z = -2..+2)
    for (let x = -13; x <= 6; x++) {
        for (let y = 6; y <= 11; y++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && (y === 6 || y === 11)) continue;
                const upperSilver = x >= -4 && y >= 9;
                const col = upperSilver
                    ? (y === 11 ? '#f2f8ff' : '#cfddea')
                    : y <= 7
                        ? '#172940'
                        : '#254266';
                g.set(x, y, z, col);
            }
        }
    }

    // Round ice-blue pressure gauge dial on both sides of receiver (x = -1..+2, y = 7..10, z = ±3)
    for (const side of [-1, 1]) {
        for (let x = -1; x <= 2; x++) {
            for (let y = 7; y <= 10; y++) {
                const corner = (x === -1 || x === 2) && (y === 7 || y === 10);
                if (corner) continue;
                const isRim = x === -1 || x === 2 || y === 7 || y === 10;
                const isNeedle = x === 0 && y === 9;
                g.set(x, y, side * 3, isRim ? '#c9daeb' : isNeedle ? '#0f1f33' : '#40b8ff', !isRim && !isNeedle);
            }
        }
    }

    // 4. Ribbed silver top radiator & under-barrel handguard (x = -12..-5)
    for (let x = -12; x <= -5; x++) {
        const rib = Math.abs(x) % 2 === 0;
        for (let z = -2; z <= 2; z++) {
            if (Math.abs(z) === 2 && !rib) continue;
            g.set(x, 12, z, rib ? '#e4effa' : '#7f99b2');
            g.set(x, 5, z, rib ? '#d8e6f5' : '#708aa3');
            if (rib && Math.abs(z) <= 1) g.set(x, 4, z, '#bfd2e6');
        }
    }

    // 5. Top glowing ice-cyan cylindrical coolant tank on twin brackets (x = -5..+5, y = 13..18)
    for (const bx of [-3, 3]) {
        g.fillBox(bx, 12, -1, bx + 1, 13, 1, '#294566');
    }
    for (let x = -5; x <= 5; x++) {
        const isCap = x <= -4 || x >= 4;
        for (let y = 13; y <= 18; y++) {
            for (let z = -2; z <= 2; z++) {
                const dy = y - 15.5;
                if (dy * dy + z * z > 6.6) continue;
                if (isCap) {
                    g.set(x, y, z, x === -5 || x === 5 ? '#96afc7' : '#e6f2ff');
                } else {
                    const hi = y >= 17 && z <= 0;
                    g.set(x, y, z, hi ? '#d6ffff' : y >= 15 ? '#66eeff' : '#2ec4f0', true);
                }
            }
        }
    }

    // 6. Iconic 4-blade X-shaped frost crystal muzzle at -X (x = -18..-14, y = 5..14)
    g.fillBox(-15, 8, -1, -13, 10, 1, '#5ce1ff', true);
    for (let step = 0; step <= 4; step++) {
        const mx = -15 - Math.floor(step * 0.75);
        for (const sy of [-1, 1]) {
            const my = 9 + sy * (step + 1);
            for (let z = -1; z <= 1; z++) {
                const tip = step >= 3 || Math.abs(z) === 0;
                g.set(mx, my, z, step >= 3 ? '#c9fcff' : tip ? '#5ce1ff' : '#289ad6', true);
            }
            // Cross blade along Z as well for full 3D silhouette
            const mz = sy * (step >= 2 ? 2 : 1);
            g.set(mx, 9, mz, step >= 3 ? '#c9fcff' : '#4ad8ff', true);
        }
    }

    const V = 0.044;
    return g.buildAtResolution(resolutionScale, V, V, V, 0, -0.5, 0, true);
}

/**
 * 3D voxel meme weapon 「烧心」 (Twin-Barrel Magma Heartburn Shotgun):
 * charred-iron & crimson stock, glowing molten lava heart-core inside receiver,
 * oversized twin crimson shotgun barrels with flame vents, gold collars, and锯齿 under-blade.
 * Grounded at minPos.y = 0.
 */
export function buildShaoxinWeaponGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Heavy crimson & dark-iron stock + pistol grip grounded at y = 0 (x = +4..+15)
    for (let x = 7; x <= 15; x++) {
        const t = (x - 7) / 8;
        const yBot = Math.round(4 - t * 3);
        const yTop = Math.round(9 - t * 1);
        for (let y = yBot; y <= yTop; y++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && (y === yBot || y === yTop)) continue;
                const col = x === 15
                    ? '#211519'
                    : y === yTop
                        ? '#b82532'
                        : x === 11 && Math.abs(z) === 2
                            ? '#f2be46'
                            : '#4a1820';
                g.set(x, y, z, col);
            }
        }
    }
    for (let y = 0; y <= 6; y++) {
        const shift = Math.floor((6 - y) * 0.35);
        for (let x = 4 + shift; x <= 6 + shift; x++) {
            for (let z = -1; z <= 1; z++) {
                g.set(x, y, z, y === 0 ? '#f2be46' : x === 4 + shift ? '#8f222c' : '#29181d');
            }
        }
    }
    for (let x = 1; x <= 4; x++) g.set(x, 3, 0, '#f2be46');
    g.set(2, 4, 0, '#ff6b3d', true);

    // 2. Armored magma receiver with glowing molten Heart-Core (x = -3..+6, y = 5..14)
    for (let x = -3; x <= 6; x++) {
        for (let y = 5; y <= 14; y++) {
            for (let z = -3; z <= 3; z++) {
                if (Math.abs(z) === 3 && (y <= 6 || y >= 13 || x <= -2 || x >= 5)) continue;
                const goldTrim = (y === 14 || y === 5) && Math.abs(z) <= 2 && (x === -3 || x === 6);
                g.set(x, y, z, goldTrim ? '#f5c249' : y >= 12 ? '#a62430' : '#2e1f24');
            }
        }
    }
    // Sculpted glowing lava heart core visible on both flanks & crown (x = -1..+3, y = 7..13)
    const heartPts: readonly (readonly [number, number, string])[] = [
        [0, 12, '#ff592b'], [2, 12, '#ff592b'],
        [-1, 11, '#ff6b3d'], [0, 11, '#ffad42'], [1, 11, '#ff6b3d'], [2, 11, '#ffad42'], [3, 11, '#ff6b3d'],
        [-1, 10, '#ff6b3d'], [0, 10, '#fff29c'], [1, 10, '#fff29c'], [2, 10, '#ffad42'], [3, 10, '#ff6b3d'],
        [0, 9, '#ff8838'], [1, 9, '#fff29c'], [2, 9, '#ff8838'],
        [1, 8, '#ff592b'],
    ];
    for (const [hx, hy, hcol] of heartPts) {
        g.set(hx, hy, -3, hcol, true);
        g.set(hx, hy, 3, hcol, true);
    }
    g.fillBox(0, 14, -1, 2, 15, 1, '#ff7b38', true);

    // 3. Twin heavy crimson-and-iron shotgun barrels with glowing flame vents (x = -17..-4, y = 6..14)
    for (let x = -17; x <= -4; x++) {
        const isMuzzle = x <= -16;
        const isCollar = x === -15 || x === -9;
        const isVent = (x === -6 || x === -8 || x === -11 || x === -13);
        for (const bz of [-2, 2]) {
            for (let y = 7; y <= 13; y++) {
                for (let dz = -1; dz <= 1; dz++) {
                    const z = bz + dz;
                    if (Math.abs(z) > 3) continue;
                    if (Math.abs(z) === 3 && (y === 7 || y === 13)) continue;
                    if (isMuzzle && Math.abs(z) === 2 && (y === 9 || y === 10 || y === 11)) {
                        g.set(x, y, z, '#fff099', true);
                    } else if (isCollar) {
                        g.set(x, y, z, '#f5c249');
                    } else if (isVent && y === 10 && Math.abs(z) === 3) {
                        g.set(x, y, z, '#ff8833', true);
                    } else {
                        g.set(x, y, z, y >= 12 ? '#cf2d38' : y <= 8 ? '#241a1e' : '#3d2c33');
                    }
                }
            }
        }
        // Center bridge rib between twin barrels
        g.fillBox(x, 8, 0, x, 13, 0, isCollar ? '#f5c249' : '#9e202b');
    }

    // 4. Jagged crimson-and-gold flame bayonet / pump under-guard (x = -14..-6, y = 3..6)
    for (let x = -14; x <= -6; x++) {
        const tooth = Math.abs(x) % 2 === 1 ? 3 : 4;
        for (let y = tooth; y <= 6; y++) {
            for (let z = -1; z <= 1; z++) {
                if (y === 3 && z !== 0) continue;
                g.set(x, y, z, y <= 4 ? '#ff7a38' : '#591c24', y === 3);
            }
        }
    }

    const V = 0.044;
    return g.buildAtResolution(resolutionScale, V, V, V, 0, -0.5, 0, true);
}

/**
 * 3D voxel meme weapon 「夯爆」 (Heavy Siege Ram-Cannon):
 * boxy obsidian-black & royal-gold riveted mortar body, slung pressurized yellow fuel drum,
 * top iron carry handle, and massive octagonal golden battering-ram muzzle collar at -X.
 * Grounded at minPos.y = 0.
 */
export function buildHangbaoWeaponGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Rear obsidian breech block, grip & pressurized golden fuel drum grounded at y = 0
    for (let y = 0; y <= 6; y++) {
        for (let x = 8; x <= 10; x++) {
            for (let z = -1; z <= 1; z++) {
                g.set(x, y, z, y === 0 ? '#f0be3d' : '#221e2b');
            }
        }
    }
    // Pressurized amber-gold fuel drum under rear (x = +1..+7, y = 0..5, z = -2..+2)
    for (let x = 1; x <= 7; x++) {
        const cap = x === 1 || x === 7;
        for (let y = 0; y <= 5; y++) {
            for (let z = -2; z <= 2; z++) {
                if ((y === 0 || y === 5) && Math.abs(z) === 2) continue;
                const glowStrip = !cap && x === 4 && y >= 2 && y <= 3 && Math.abs(z) === 2;
                g.set(x, y, z, cap ? '#2b2536' : glowStrip ? '#fff5ad' : y >= 3 ? '#ffd24c' : '#d49622', glowStrip);
            }
        }
    }
    // Rear counterweight bumper (x = +10..+15, y = 6..13)
    for (let x = 10; x <= 15; x++) {
        for (let y = 6; y <= 13; y++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && (y === 6 || y === 13)) continue;
                const gold = x === 15 || (x === 13 && (y === 6 || y === 13));
                g.set(x, y, z, gold ? '#f2c144' : '#1d1a26');
            }
        }
    }

    // 2. Massive boxy obsidian siege barrel with royal-gold reinforcement bands & rivets (x = -10..+10, y = 5..16)
    for (let x = -10; x <= 10; x++) {
        const isBand = x === 9 || x === 3 || x === -4;
        for (let y = 5; y <= 16; y++) {
            for (let z = -3; z <= 3; z++) {
                const corner = Math.abs(z) === 3 && (y === 5 || y === 16);
                if (corner) continue;
                const rivet = !isBand && (x === 6 || x === 0 || x === -7) && (y === 7 || y === 14) && Math.abs(z) === 3;
                const col = isBand
                    ? (y >= 14 ? '#ffe47a' : '#dda52c')
                    : rivet
                        ? '#ffe47a'
                        : y >= 14
                            ? '#342f42'
                            : '#1e1b29';
                g.set(x, y, z, col);
            }
        }
    }
    // Heavy top iron & gold carry handle (x = -3..+5, y = 17..19)
    g.fillBox(4, 17, -1, 5, 18, 1, '#dda52c');
    g.fillBox(-3, 17, -1, -2, 18, 1, '#dda52c');
    g.fillBox(-3, 19, -1, 5, 19, 1, '#2a2538');

    // 3. Giant octagonal golden battering-ram muzzle collar at -X (x = -17..-11, y = 3..18, z = -4..+4)
    for (let x = -16; x <= -11; x++) {
        for (let y = 3; y <= 18; y++) {
            for (let z = -4; z <= 4; z++) {
                const dy = Math.abs(y - 10.5);
                const dz = Math.abs(z);
                if (dy + dz > 9.5) continue; // crisp octagonal chamfer
                const inBore = x <= -14 && dy <= 3.0 && dz <= 2;
                if (inBore) {
                    if (x === -14) g.set(x, y, z, dy <= 1.5 && dz <= 1 ? '#fff9c4' : '#ffaa2b', true);
                    continue;
                }
                const outerEdge = dy >= 6.5 || dz === 4 || x === -16 || x === -11;
                g.set(x, y, z, outerEdge ? (y >= 12 ? '#ffe680' : '#eba828') : '#292436');
            }
        }
    }
    // 4 golden battering-ram impact studs on front face (x = -17)
    for (const [sy, sz] of [[15, -2], [15, 2], [6, -2], [6, 2]] as const) {
        g.fillBox(-17, sy, sz, -17, sy + 1, sz, '#fff099', true);
    }

    const V = 0.044;
    return g.buildAtResolution(resolutionScale, V, V, V, 0, -0.5, 0, true);
}

/**
 * 3D voxel meme weapon 「红温」 (Overheated Crimson Steam Rotary Minigun):
 * rear crimson D-handle, copper-wrapped red motor housing, twin brass steam exhaust pipes,
 * slung crimson-and-brass drum, red pressure dial, and 4 glowing hot-pink/crimson rotary barrels.
 * Grounded at minPos.y = 0.
 */
export function buildHongwenWeaponGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Rear crimson D-ring spade handle (x = +10..+15, y = 3..11)
    for (let x = 10; x <= 15; x++) {
        for (let y = 3; y <= 11; y++) {
            const hole = x >= 12 && x <= 13 && y >= 5 && y <= 9;
            if (hole) continue;
            for (let z = -1; z <= 1; z++) {
                g.set(x, y, z, x >= 14 || y === 11 ? '#e0284a' : '#8f172d');
            }
        }
    }

    // 2. Underslung crimson-and-brass pressurized drum grounded at y = 0 (x = -2..+6, y = 0..5)
    for (let x = -2; x <= 6; x++) {
        const brassBand = x <= -1 || x >= 5;
        for (let y = 0; y <= 5; y++) {
            for (let z = -2; z <= 2; z++) {
                if ((y === 0 || y === 5) && Math.abs(z) === 2) continue;
                g.set(x, y, z, brassBand ? (y >= 3 ? '#f0ad56' : '#b5712a') : (y >= 3 ? '#d62246' : '#87142b'));
            }
        }
    }

    // 3. Crimson cylindrical motor body wrapped in 3 copper coils (x = -1..+10, y = 5..14, z = -3..+3)
    for (let x = -1; x <= 10; x++) {
        const isCoil = x === 8 || x === 6 || x === 4;
        const isFrontCollar = x <= 1;
        for (let y = 5; y <= 14; y++) {
            for (let z = -3; z <= 3; z++) {
                const dy = y - 9.5;
                if (dy * dy + z * z > 18.5) continue;
                if (isFrontCollar) {
                    g.set(x, y, z, y >= 11 ? '#f5b864' : '#bd782e');
                } else if (isCoil && (Math.abs(z) >= 2 || y >= 13 || y <= 6)) {
                    g.set(x, y, z, y >= 11 ? '#f2b15c' : '#a86524');
                } else {
                    g.set(x, y, z, y >= 12 ? '#f2385a' : y >= 8 ? '#c91e3e' : '#801327');
                }
            }
        }
    }
    // Overloaded red pressure dial on both sides (x = +1..+3, y = 8..11, z = ±4)
    for (const side of [-1, 1]) {
        for (let x = 1; x <= 3; x++) {
            for (let y = 8; y <= 11; y++) {
                if ((x === 1 || x === 3) && (y === 8 || y === 11)) continue;
                const rim = x === 1 || x === 3 || y === 8 || y === 11;
                g.set(x, y, side * 4, rim ? '#e69f49' : '#ff2e5f', !rim);
            }
        }
        // Brass side guard bar
        g.fillBox(2, 6, side * 3, 6, 7, side * 3, '#d9913d');
    }

    // 4. Twin brass steam exhaust chimneys on top + glowing steam puffs (x = +2..+7, y = 14..20)
    for (const cx of [2, 6]) {
        for (let y = 14; y <= 18; y++) {
            const cap = y === 18;
            const span = cap ? 1 : 0;
            for (let dx = -span; dx <= 1; dx++) {
                for (let z = -1; z <= 1; z++) {
                    if (cap && Math.abs(z) === 1 && dx === -1) continue;
                    g.set(cx + dx, y, z, cap ? '#f5ba69' : '#bf792e');
                }
            }
        }
        g.set(cx, 19, 0, '#ffe3ec', true);
        g.set(cx + 1, 20, 0, '#ffffff', true);
    }

    // 5. 4-barrel rotary cluster with brass collar & glowing hot-pink/crimson tips (x = -17..-2)
    const barrelOffsets: readonly (readonly [number, number])[] = [
        [12, -1], [12, 2], [8, -1], [8, 2],
    ];
    for (let x = -17; x <= -2; x++) {
        const isClamp = x === -9 || x === -10;
        const isRedHot = x <= -11;
        if (isClamp) {
            for (let y = 6; y <= 14; y++) {
                for (let z = -3; z <= 3; z++) {
                    if (Math.abs(y - 10) + Math.abs(z) > 6) continue;
                    g.set(x, y, z, y >= 11 ? '#f5b864' : '#b8722a');
                }
            }
            continue;
        }
        for (const [by, bz] of barrelOffsets) {
            for (let dy = 0; dy <= 1; dy++) {
                for (let dz = -1; dz <= 0; dz++) {
                    const y = by + dy;
                    const z = bz + dz;
                    if (isRedHot) {
                        const col = x <= -15 ? '#ff8ca8' : x <= -13 ? '#ff3868' : '#d91e49';
                        g.set(x, y, z, col, x <= -13);
                    } else {
                        g.set(x, y, z, dy === 1 ? '#8a675a' : '#57403a');
                    }
                }
            }
        }
    }

    const V = 0.044;
    return g.buildAtResolution(resolutionScale, V, V, V, 0, -0.5, 0, true);
}

/**
 * 3D voxel meme weapon 「大结果」 (Apex Astral Split-Rail Launcher):
 * royal-purple & pearl-white stock, swept golden angel/crown wings on receiver,
 * symmetrical upper & lower gold-lined railgun prongs, and a levitating violet-cyan plasma sphere.
 * Grounded at minPos.y = 0.
 */
export function buildDajieguoWeaponGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Royal-purple & pearl-white stock + grip grounded at y = 0 (x = +3..+16)
    for (let x = 7; x <= 16; x++) {
        const t = (x - 7) / 9;
        const yBot = Math.round(4 - t * 3);
        const yTop = Math.round(10 - t * 2);
        for (let y = yBot; y <= yTop; y++) {
            for (let z = -1; z <= 1; z++) {
                const col = x >= 15
                    ? '#6f42b5'
                    : y >= yTop - 1 && x <= 13
                        ? '#f5f0ff'
                        : '#3e2170';
                g.set(x, y, z, col);
            }
        }
    }
    for (let y = 0; y <= 6; y++) {
        const shift = Math.floor((6 - y) * 0.35);
        for (let x = 4 + shift; x <= 6 + shift; x++) {
            for (let z = -1; z <= 1; z++) {
                g.set(x, y, z, y === 0 ? '#f5c84c' : '#351c61');
            }
        }
    }
    for (let x = 1; x <= 4; x++) g.set(x, 3, 0, '#4c2b85');
    g.set(3, 4, 0, '#ffd859');

    // 2. Pearl-white & deep-violet accelerator receiver (x = -4..+7, y = 5..15, z = -2..+2)
    for (let x = -4; x <= 7; x++) {
        for (let y = 5; y <= 15; y++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && (y === 5 || y === 15)) continue;
                const centerStripe = y >= 9 && y <= 11;
                const pearlPanel = !centerStripe && x >= -2 && x <= 4 && (y >= 12 || y <= 8);
                g.set(
                    x, y, z,
                    centerStripe ? '#5a319e' : pearlPanel ? '#f2edfc' : '#321a5c',
                );
            }
        }
    }

    // 3. Swept golden crown / angel wings flanking receiver & rising above comb (x = +3..+12, y = 11..19)
    const wingPts: readonly (readonly [number, number])[] = [
        [3, 12], [4, 13], [5, 13], [5, 14], [6, 14], [6, 15], [7, 15], [7, 16],
        [8, 16], [8, 17], [9, 17], [10, 18], [11, 18], [12, 19],
        [6, 12], [7, 13], [8, 14], [9, 15], [10, 15],
        [4, 16], [5, 17], [6, 18], [7, 19],
    ];
    for (const side of [-1, 1]) {
        for (const [wx, wy] of wingPts) {
            const z = wy >= 16 ? side * 2 : side * 3;
            g.set(wx, wy, z, wy >= 17 ? '#fff099' : '#f2bd3d');
            if (wy >= 15) g.set(wx, wy, side * 1, '#d99f26');
        }
    }

    // 4. Symmetrical split upper & lower purple-and-gold railgun prongs (x = -18..-5)
    for (let x = -18; x <= -5; x++) {
        const hookedTip = x <= -16;
        // Upper prong (y = 14..17, inner gold rail at y = 14, hook down to y = 13 at tip)
        for (let y = hookedTip ? 13 : 14; y <= 17; y++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && y === 17) continue;
                const goldJaw = y <= 14 || x <= -17 || (x === -5 && y <= 15);
                g.set(x, y, z, goldJaw ? (y === 14 ? '#ffe680' : '#e6ae35') : '#46267d');
            }
        }
        // Lower prong (y = 3..6, inner gold rail at y = 6, hook up to y = 7 at tip)
        for (let y = 3; y <= (hookedTip ? 7 : 6); y++) {
            for (let z = -2; z <= 2; z++) {
                if (Math.abs(z) === 2 && y === 3) continue;
                const goldJaw = y >= 6 || x <= -17 || (x === -5 && y >= 5);
                g.set(x, y, z, goldJaw ? (y === 6 ? '#ffe680' : '#e6ae35') : '#46267d');
            }
        }
    }

    // 5. Levitating glowing violet-magenta & cyan-rimmed plasma sphere between the rails! (center x=-12, y=10, z=0)
    fillEllipsoid(g, -12, 10, 0, 2.9, 2.9, 2.9, (x, y, z, _nx, _ny, _nz, r2) => {
        if (r2 > 0.72 && (Math.abs(z) <= 1 || y === 12 || y === 8)) return '#54f2ff';
        if (x <= -13 && y >= 11 && z <= 0) return '#ffffff';
        return r2 < 0.35 ? '#f5b8ff' : '#cc5cff';
    }, true);

    const V = 0.044;
    return g.buildAtResolution(resolutionScale, V, V, V, 0, -0.5, 0, true);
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




