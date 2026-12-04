import { VoxelGrid, fillEllipsoid, type VoxelGeometryData } from './VoxelGrid';

export function buildFishGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Dark navy boots & short leg peeks (y = 0..4)
    for (const side of [-1, 1]) {
        const bx = side * 2;
        for (let y = 0; y <= 3; y++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (let z = -3; z <= 1; z++) {
                    if (y === 3 && z === -3) continue;
                    if (Math.abs(dx) === 1 && (z === -3 || z === 1) && y >= 1) continue;
                    if (y === 0) g.set(bx + dx, y, z, '#121836');
                    else if (y <= 2) g.set(bx + dx, y, z, z === -3 ? '#263470' : '#1b2452');
                    else g.set(bx + dx, y, z, '#24316b');
                }
            }
        }
        // Gold boot side button & leg peek
        g.set(side * 3, 2, -1, '#ffd452');
        g.set(bx, 4, -1, '#ffe2d4');
        g.set(bx, 4, 0, '#ffe2d4');
    }

    // 2. Flared bell skirt, white apron, gold buttons & fur hem (y = 4..9)
    for (let y = 4; y <= 9; y++) {
        const t = (y - 4) / 5;
        const rx = 6.2 - t * 2.1;
        const rz = 4.9 - t * 1.5;
        for (let x = -6; x <= 6; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const ax = Math.abs(x);
                if (y === 4 || (y === 5 && r2 > 0.72)) {
                    g.set(x, y, z, z > 1 ? '#d7e2f7' : '#f4f7ff');
                } else if (y === 9) {
                    const front = z < 0 && r2 > 0.55;
                    g.set(x, y, z, front && ax <= 1 ? '#ffd452' : '#13193b');
                } else if (z < 0 && ax <= 2) {
                    g.set(x, y, z, '#f7faff');
                } else {
                    g.set(x, y, z, (x + y) % 3 === 0 ? '#233069' : '#1b2454');
                }
            }
        }
        // Surface gold studs & gold skirt embroidery on front/back
        if (y === 6 || y === 8) {
            for (const bx of [-1, 1]) {
                for (let z = -5; z <= -1; z++) {
                    if (g.has(bx, y, z)) {
                        g.set(bx, y, z, '#ffd452');
                        break;
                    }
                }
            }
        }
        if (y === 5 || y === 6) {
            for (const bx of [-4, 4]) {
                for (let z = -5; z <= -1; z++) {
                    if (g.has(bx, y, z)) {
                        if ((y === 5 && Math.abs(bx) === 4) || y === 6) g.set(bx, y, z, '#eab949');
                        break;
                    }
                }
            }
        }
    }

    // 3. Navy capelet, white fur trim, gold shoulder scrolls, cuffs & chest bow (y = 9..13)
    for (let y = 9; y <= 13; y++) {
        const t = (y - 9) / 4;
        const rx = 5.9 - t * 2.4;
        const rz = 4.6 - t * 1.5;
        for (let x = -6; x <= 6; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                if (y === 9 && r2 > 0.62) {
                    g.set(x, y, z, z > 1 ? '#d7e2f7' : '#f4f7ff');
                } else if (y === 13) {
                    g.set(x, y, z, z > 1 ? '#dce6fa' : '#f7f9ff');
                } else if (y >= 10) {
                    g.set(x, y, z, '#1e295c');
                }
            }
        }
    }
    // Gold capelet embroidery & shoulder accents (front + back)
    for (const sx of [-4, -3, 3, 4]) {
        g.set(sx, 11, -3, '#f2c44d');
        g.set(sx, 11, 3, '#f2c44d');
    }
    // Cute peeking hands & fur cuffs
    for (const side of [-1, 1]) {
        g.set(side * 6, 9, -1, '#f4f7ff');
        g.set(side * 6, 9, 0, '#f4f7ff');
        g.set(side * 6, 8, -1, '#ffe4d6');
        g.set(side * 6, 9, -2, '#ffd452');
    }
    // Chest bow & pearl brooch
    for (const bx of [-2, -1, 1, 2]) {
        g.set(bx, 12, -4, '#161e45');
        g.set(bx, 11, -4, '#161e45');
    }
    g.set(0, 12, -5, '#fff6cc');
    g.set(0, 11, -4, '#ffd452');

    // 4. Chibi head & crisp front face (y = 14..26)
    fillEllipsoid(g, 0, 20, 0, 6.8, 5.8, 5.8, (x, y, z) => {
        if (z <= -2 && Math.abs(x) <= 5 && y >= 15 && y <= 22) return '#ffe5d6';
        return '#253370';
    });

    // Flatten eye/cheek plane at z = -5 so anime eyes & blush render crisply without stair-stepping
    for (let x = -4; x <= 4; x++) {
        for (let y = 16; y <= 20; y++) {
            g.set(x, y, -5, '#ffe5d6');
            g.del(x, y, -6);
        }
    }
    // Blush & tiny smile
    g.set(4, 16, -5, '#ffb4ac');
    g.set(-4, 16, -5, '#ffb4ac');
    g.set(0, 16, -5, '#b36266');

    // Big sparkling sapphire-blue eyes (|x| = 2..4, y = 17..20)
    // Both eyes share top-left (+X) specular sparkle like anime cel-shading
    for (const side of [-1, 1]) {
        for (let dx = 2; dx <= 4; dx++) g.set(side * dx, 20, -5, '#14172b');
        g.set(side * 5, 20, -4, '#14172b');

        const specX = side > 0 ? 3 : -2;
        for (let dx = 2; dx <= 4; dx++) {
            const x = side * dx;
            g.set(x, 19, -5, x === specX ? '#ffffff' : '#132766');
            g.set(x, 18, -5, dx === 3 ? '#1842a8' : '#1d56c4');
            g.set(x, 17, -5, dx === 3 ? '#5cd4ff' : '#2ea6ff');
        }
    }

    // 5. Crown hair, protruding bangs & cyan side-cheek curls
    fillEllipsoid(g, 0, 21, 0.4, 7.6, 5.9, 6.2, (x, y, z) => {
        if (z < -1 && y < 22 && Math.abs(x) <= 5) return null; // leave face open
        if (y >= 23 && y <= 24 && z <= 2 && Math.abs(x) <= 5) return '#3c55bd';
        return (x + z) % 3 === 0 ? '#2e418f' : '#253370';
    });

    // Side temple hair smoothing the transition from bangs to cheek locks
    for (const side of [-1, 1]) {
        for (let y = 16; y <= 21; y++) {
            g.set(side * 6, y, -3, '#263575');
            g.set(side * 6, y, -2, '#253370');
            if (y >= 19) g.set(side * 5, y, -5, '#263575');
        }
    }

    // Front bangs & center forelock (z = -6)
    for (let x = -5; x <= 5; x++) {
        const ax = Math.abs(x);
        const minBangY = ax === 0 ? 19 : ax === 1 ? 20 : ax <= 4 ? 21 : 17;
        for (let y = minBangY; y <= 24; y++) {
            g.set(x, y, -6, y === 23 ? '#3c55bd' : '#263678');
        }
    }
    // Iconic electric-cyan inner cheek hair locks (y = 12..17)
    for (const side of [-1, 1]) {
        g.set(side * 5, 17, -5, '#2466cc');
        g.set(side * 5, 16, -5, '#207be0');
        g.set(side * 5, 15, -5, '#2699ff');
        g.set(side * 5, 14, -5, '#38b6ff');
        g.set(side * 4, 13, -5, '#4bc7ff');
        g.set(side * 5, 13, -4, '#38b6ff');
    }

    // 6. Lush cascading wavy back & side hair (y = 5..21, z = 0..+8)
    for (let y = 5; y <= 21; y++) {
        const t = (21 - y) / 16;
        const rx = Math.round(7.4 + Math.sin(t * Math.PI * 0.75) * 2.2);
        const minZ = y >= 15 ? 0 : 2;
        const baseMaxZ = 6 + Math.round(Math.sin(t * Math.PI) * 1.4);
        const hairColor = y >= 16
            ? '#263575'
            : y >= 11
                ? '#2154b8'
                : y >= 8
                    ? '#1c80f0'
                    : '#3bb8ff';

        for (let x = -rx; x <= rx; x++) {
            const ax = Math.abs(x);
            if (y === 5 && (ax === 2 || ax === 3 || ax === 6 || ax >= 8)) continue;
            if (y === 6 && (ax === 3 || ax >= 9)) continue;
            const waveZ = Math.round(Math.cos(x * 0.7 + y * 0.35) * 0.8);
            const maxZ = Math.min(8, baseMaxZ + waveZ);
            for (let z = minZ; z <= maxZ; z++) {
                if (z < 3 && ax < 6 && y < 14) continue;
                const edgeBright = (z === maxZ || ax >= rx - 1) && y < 11 ? '#4dc8ff' : hairColor;
                g.set(x, y, z, edgeBright);
            }
        }
    }

    // Side ponytail sweeping out on screen-right (-X) with flared cyan tips
    fillEllipsoid(g, -9.5, 19, 3, 2.7, 3.8, 2.5, (_x, y) => {
        if (y <= 16) return '#2ca8ff';
        if (y <= 18) return '#2068d4';
        return '#2a3c85';
    });
    g.set(-12, 18, 3, '#2ca8ff');
    g.set(-12, 17, 3, '#3ec0ff');
    g.set(-13, 16, 3, '#54cfff');
    g.set(-11, 15, 4, '#4dc8ff');

    // 7. Side fin-ears & pinched 3D bright blue bows with gold pearls (x = ±7..±12, y = 17..21)
    for (const side of [-1, 1]) {
        for (let dx = 7; dx <= 12; dx++) {
            const x = side * dx;
            const topY = dx <= 9 ? 19 : 18;
            const botY = dx <= 9 ? 18 : 17;
            for (let z = -1; z <= 1; z++) {
                if (dx >= 11 && z !== 0) continue;
                g.set(x, topY, z, '#1a2352');
                g.set(x, botY, z, '#f2f6ff');
            }
        }
        // Pinched butterfly bow on top of fin-ear
        for (let dx = 7; dx <= 10; dx++) {
            const x = side * dx;
            const isKnot = dx === 8;
            const zSpan = isKnot ? 1 : 1;
            for (let z = -zSpan; z <= zSpan; z++) {
                if (isKnot && z === 0) continue;
                g.set(x, 20, z, isKnot ? '#ffd452' : '#1a76f0');
                if (!isKnot) g.set(x, 21, z, dx === 9 ? '#38a3ff' : '#2486f5');
            }
        }
        g.set(side * 8, 20, 0, '#1a76f0');
        g.set(side * 8, 20, -1, '#ffd452');
        g.set(side * 8, 20, 1, '#ffd452');
    }

    // 8. Large iconic curved ahoge curving up & screen-left (+X) (y = 26..33)
    const ahogePts: readonly (readonly [number, number])[] = [
        [0, 26], [0, 27], [1, 28], [1, 29], [2, 30], [2, 31],
        [3, 32], [4, 32], [5, 32], [6, 32], [7, 31], [7, 30], [7, 29], [6, 28],
    ];
    for (let i = 0; i < ahogePts.length; i++) {
        const [ax, ay] = ahogePts[i];
        const tone = i >= 6 && i <= 10 ? '#354aa3' : '#24326e';
        g.set(ax, ay, 0, tone);
        if (i < 11) g.set(ax, ay, 1, tone);
        if (i >= 2 && i <= 8) g.set(ax, ay - 1, 0, '#1e2a5c');
    }

    // 9. Tilted mini top hat ("IV" + gold band + white lace brim + white roses) on screen-right (-X)
    const hx = -4;
    const hz = -1;
    // White scalloped lace brim (y = 26)
    for (let dx = -3; dx <= 3; dx++) {
        for (let dz = -3; dz <= 3; dz++) {
            if (Math.abs(dx) + Math.abs(dz) > 4) continue;
            g.set(hx + dx, 26, hz + dz, '#f4f7ff');
        }
    }
    // Hat cylinder: gold band (y = 27) + taller navy crown (y = 28..31)
    for (let y = 27; y <= 31; y++) {
        for (let dx = -2; dx <= 2; dx++) {
            for (let dz = -2; dz <= 2; dz++) {
                if (Math.abs(dx) === 2 && Math.abs(dz) === 2) continue;
                g.set(hx + dx, y, hz + dz, y === 27 ? '#f2c44d' : y === 31 ? '#2b3978' : '#1b234d');
            }
        }
    }
    // Crisp gold "IV" emblem on hat front (y = 29..30) & gold clasp on back
    g.set(hx + 1, 30, hz - 2, '#ffe278');
    g.set(hx + 1, 29, hz - 2, '#ffe278');
    g.set(hx, 29, hz - 2, '#ffe278');
    g.set(hx - 1, 30, hz - 2, '#ffe278');
    g.set(hx, 29, hz + 2, '#ffe278');
    // White roses & olive leaves tucked on the outer brim (y = 26..27) so "IV" stays legible
    g.set(hx - 2, 26, hz - 3, '#8fa848');
    g.set(hx - 1, 27, hz - 3, '#ffffff');
    g.set(hx, 26, hz - 3, '#ffffff');
    g.set(hx + 1, 27, hz - 3, '#eef3ff');
    g.set(hx + 2, 26, hz - 3, '#8fa848');

    const V = 0.044;
    return g.buildAtResolution(resolutionScale, V, V, V, 0, -0.5, 0, true);
}


/**
 * 3D voxel enemy 飞飞鼠 (Faker pear-shaped rodent):
 * charcoal flat cap with top button, round ears, big wide eyes in 3D dark glasses,
 * cream snout with mustache & two buck teeth, cream belly with chest spot, and curled fluffy tail.
 * Front faces -Z, grounded at minPos.y = 0.
 */
export function buildSquirrelGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Plump rodent feet (y = 0..1)
    for (const side of [-1, 1]) {
        const fx = side * 4;
        for (let dx = -1; dx <= 1; dx++) {
            for (let z = -4; z <= 1; z++) {
                if (Math.abs(dx) === 1 && (z === -4 || z === 1)) continue;
                g.set(fx + dx, 0, z, '#6e6866');
                g.set(fx + dx, 1, z, '#a89e97');
            }
        }
    }

    // 2. Plump pear body & cream belly with dark oval chest spot (y = 2..15)
    for (let y = 2; y <= 15; y++) {
        const t = (y - 2) / 13;
        // Distinct plump pear-shaped hips (widest at y = 5..8, narrowing cleanly to neck)
        const bulge = Math.sin(Math.min(1, t * 1.18) * Math.PI * 0.72);
        const rx = 5.2 + bulge * 3.1;
        const rz = 4.4 + bulge * 2.6;

        for (let x = -9; x <= 9; x++) {
            for (let z = -7; z <= 7; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const ax = Math.abs(x);
                const bellyHalfW = y <= 9 ? 4.8 : Math.max(2.3, 4.8 - (y - 9) * 0.52);
                const isBelly = z < -1 && ax <= bellyHalfW && y >= 3 && y <= 13;
                if (isBelly) {
                    g.set(x, y, z, r2 > 0.78 ? '#e2d2c4' : '#f5e6d8');
                } else {
                    g.set(x, y, z, z > 3 ? '#666260' : (x + y) % 3 === 0 ? '#7d7976' : '#8a8582');
                }
            }
        }
        // Signature charcoal oval chest spot on front belly (y = 10..11)
        if (y === 10 || y === 11) {
            for (let x = -2; x <= 2; x++) {
                if (y === 11 && Math.abs(x) === 2) continue;
                for (let z = -7; z <= -2; z++) {
                    if (g.has(x, y, z)) {
                        g.set(x, y, z, '#5e5857');
                        break;
                    }
                }
            }
        }
    }

    // 3. Short chubby arms hanging on sides (y = 6..12, x = ±8..±10)
    for (const side of [-1, 1]) {
        for (let y = 6; y <= 12; y++) {
            const outX = y >= 10 ? 7 : 8;
            const maxDx = y === 6 ? 1 : 2;
            for (let dx = 0; dx < maxDx; dx++) {
                for (let z = -2; z <= 1; z++) {
                    if (y === 6 && z === 1) continue;
                    g.set(side * (outX + dx), y, z, y <= 7 ? '#a89e97' : '#827e7b');
                }
            }
        }
    }

    // 4. Round head, cream cheek mask, snout, mustache, buck teeth & round glasses (y = 14..22)
    fillEllipsoid(g, 0, 18.5, 0, 6.0, 4.8, 5.4, (x, y, z) => {
        if (z <= -3 && Math.abs(x) <= 4 && y >= 14 && y <= 21) return '#f5e6d8';
        if (z <= -3 && Math.abs(x) >= 4 && Math.abs(x) <= 5 && y >= 15 && y <= 17) return '#a89e97';
        return z > 3 ? '#666260' : '#878380';
    });

    // Flatten eye plane at z = -5 for clean eyes & 3D round glasses
    for (let x = -4; x <= 4; x++) {
        for (let y = 18; y <= 21; y++) {
            g.set(x, y, -5, '#f5e6d8');
        }
    }

    // Protruding cream snout & open mouth (y = 13..18, z = -6)
    for (let x = -2; x <= 2; x++) {
        for (let y = 13; y <= 18; y++) {
            if (Math.abs(x) === 2 && (y === 13 || y === 14 || y === 18)) continue;
            g.set(x, y, -6, '#f5e6d8');
        }
    }
    // Wide grey nose (y = 17..18, z = -7)
    for (let x = -1; x <= 1; x++) {
        g.set(x, 18, -7, '#6b6665');
        g.set(x, 17, -7, Math.abs(x) === 1 ? '#3d3938' : '#7a7473');
    }
    // Handlebar mustache
    g.set(-3, 15, -6, '#575150');
    g.set(-2, 16, -7, '#575150');
    g.set(-1, 16, -7, '#575150');
    g.set(1, 16, -7, '#575150');
    g.set(2, 16, -7, '#575150');
    g.set(3, 15, -6, '#575150');
    // Open mouth tucked cleanly inside muzzle with pink tongue & two white buck teeth
    g.set(-1, 15, -6, '#ffffff');
    g.set(0, 15, -6, '#4a2b2e');
    g.set(1, 15, -6, '#ffffff');
    g.set(-1, 14, -6, '#4f2d30');
    g.set(0, 14, -6, '#d1777c');
    g.set(1, 14, -6, '#4f2d30');
    g.set(0, 13, -6, '#876062');

    // Big wide eyes & chamfered 3D round glasses frames
    for (const side of [-1, 1]) {
        g.set(side * 2, 19, -5, '#ffffff');
        g.set(side * 3, 19, -5, '#ffffff');
        g.set(side * 2, 20, -5, '#ffffff');
        g.set(side * 3, 20, -5, '#ffffff');
        // Centered crisp pupil
        g.set(side * 2, 19, -5, '#19171a');

        // Chamfered round glasses rim at z = -6
        g.set(side * 2, 21, -6, '#24201e');
        g.set(side * 3, 21, -6, '#24201e');
        g.set(side * 4, 20, -6, '#24201e');
        g.set(side * 4, 19, -6, '#24201e');
        g.set(side * 2, 18, -6, '#24201e');
        g.set(side * 3, 18, -6, '#24201e');
        g.set(side * 1, 19, -6, '#24201e');
        // Temple arms along head sides
        for (let z = -4; z <= -1; z++) g.set(side * 6, 20, z, '#24201e');
    }
    g.set(0, 20, -6, '#24201e'); // glasses bridge
    g.set(-1, 20, -6, '#24201e');
    g.set(1, 20, -6, '#24201e');

    // 5. Round rodent ears peeking above cap (y = 24..27)
    for (const side of [-1, 1]) {
        const ex = side * 4;
        for (let dx = -1; dx <= 1; dx++) {
            for (let y = 24; y <= 27; y++) {
                if (Math.abs(dx) === 1 && y === 27) continue;
                g.set(ex + dx, y, 1, '#5e5a58');
                if (dx === 0 && (y === 25 || y === 26)) {
                    g.set(ex + dx, y, 0, '#f5e6d8');
                } else {
                    g.set(ex + dx, y, 0, '#7a7673');
                }
            }
        }
    }

    // 6. Charcoal flat cap / beret + visor + top button (y = 22..26)
    for (let y = 22; y <= 25; y++) {
        const rx = y === 25 ? 4.8 : y === 24 ? 6.2 : 6.9;
        const rz = y === 25 ? 4.4 : y === 24 ? 5.6 : 6.2;
        for (let x = -7; x <= 7; x++) {
            for (let z = -6; z <= 6; z++) {
                if ((x / rx) ** 2 + (z / rz) ** 2 > 1.0) continue;
                g.set(x, y, z, y === 25 ? '#353438' : '#29282c');
            }
        }
    }
    // Protruding flat-cap front visor & top button
    for (let x = -5; x <= 5; x++) {
        g.set(x, 22, -6, '#1c1b1f');
        if (Math.abs(x) <= 3) g.set(x, 22, -7, '#18171a');
    }
    g.set(0, 26, 0, '#19181c');

    // 7. Fluffy curled rodent tail on back (+Z, y = 4..14)
    const tailSpine: readonly (readonly [number, number, number])[] = [
        [4, 5, 1], [5, 6, 1], [7, 7, 2], [9, 8, 2], [11, 8, 2], [13, 8, 2], [14, 7, 2],
    ];
    for (const [ty, tz, rad] of tailSpine) {
        fillEllipsoid(g, 0, ty, tz, rad, 1.5, 1.5, (_x, y, z) => (
            y > ty && z < tz ? '#9e9894' : '#7c7774'
        ));
    }

    const V = 0.044;
    return g.buildAtResolution(resolutionScale, V, V, V, 0, -0.5, 0, true);
}


type EyePalette = {
    brow: string;
    top: string;
    mid: string;
    bot: string;
    hi: string;
};

/** Shared chibi head, flat anime face plane, blush, smile & sparkling eyes (y = 14..26). */
function sculptChibiHead(
    g: VoxelGrid,
    baseHair: string,
    leftEye: EyePalette,
    rightEye: EyePalette = leftEye,
    skin = '#ffe5d6',
    blush = '#ffb4ac',
) {
    fillEllipsoid(g, 0, 20, 0, 6.8, 5.8, 5.8, (x, y, z) => {
        if (z <= -2 && Math.abs(x) <= 5 && y >= 15 && y <= 22) return skin;
        return baseHair;
    });
    for (let x = -4; x <= 4; x++) {
        for (let y = 16; y <= 20; y++) {
            g.set(x, y, -5, skin);
            g.del(x, y, -6);
        }
    }
    g.set(4, 16, -5, blush);
    g.set(-4, 16, -5, blush);
    g.set(0, 16, -5, '#b36266');

    for (const side of [-1, 1]) {
        const pal = side > 0 ? leftEye : rightEye;
        for (let dx = 2; dx <= 4; dx++) g.set(side * dx, 20, -5, pal.brow);
        g.set(side * 5, 20, -4, pal.brow);
        const specX = side > 0 ? 3 : -2;
        for (let dx = 2; dx <= 4; dx++) {
            const x = side * dx;
            g.set(x, 19, -5, x === specX ? '#ffffff' : pal.top);
            g.set(x, 18, -5, dx === 3 ? pal.mid : pal.top);
            g.set(x, 17, -5, dx === 3 ? pal.hi : pal.bot);
        }
    }
}

/**
 * 3D voxel mascot hero 银鳞龙:
 * silver-white wavy hair with lavender sheen, curved dragon horns, elf ears, violet eyes,
 * white & silver layered ceremonial dress, curled dragon tail, and hovering pale-blue mini spirit.
 * Front faces -Z, grounded at minPos.y = 0.
 */
export function buildDragonGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Silver-white shoes & legs (y = 0..4)
    for (const side of [-1, 1]) {
        const bx = side * 2;
        for (let y = 0; y <= 3; y++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (let z = -3; z <= 1; z++) {
                    if (y === 3 && z === -3) continue;
                    if (Math.abs(dx) === 1 && (z === -3 || z === 1) && y >= 1) continue;
                    g.set(bx + dx, y, z, y === 0 ? '#696682' : y <= 2 ? '#c5c2db' : '#eceaf7');
                }
            }
        }
        g.set(bx, 4, -1, '#ffe4d6');
        g.set(bx, 4, 0, '#ffe4d6');
    }

    // 2. Layered silver-white & lavender gown with front leg slit (y = 4..13)
    for (let y = 4; y <= 9; y++) {
        const t = (y - 4) / 5;
        const rx = 6.2 - t * 2.2;
        const rz = 4.8 - t * 1.5;
        for (let x = -6; x <= 6; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                if (z < -1 && x >= 1 && x <= 2 && y <= 6) {
                    g.set(x, y, z, '#ffe4d6');
                } else if (y === 4 || (y === 5 && r2 > 0.72)) {
                    g.set(x, y, z, '#f7f7ff');
                } else if (y === 9) {
                    g.set(x, y, z, Math.abs(x) <= 1 && z < 0 ? '#b7a8e8' : '#7b7899');
                } else {
                    g.set(x, y, z, (x + y) % 3 === 0 ? '#d8d5eb' : '#edeaf7');
                }
            }
        }
    }
    for (let y = 10; y <= 13; y++) {
        const t = (y - 10) / 3;
        const rx = 5.4 - t * 1.9;
        const rz = 4.1 - t * 1.2;
        for (let x = -5; x <= 5; x++) {
            for (let z = -4; z <= 4; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                g.set(x, y, z, y === 13 ? '#f7f7ff' : z < 0 && Math.abs(x) <= 2 ? '#ffffff' : '#9692b3');
            }
        }
    }
    for (const side of [-1, 1]) {
        g.set(side * 5, 9, -1, '#f4f4ff');
        g.set(side * 5, 8, -1, '#ffe4d6');
        g.set(side * 4, 12, -3, '#c8b8ff');
    }

    // 3. Head & soft violet eyes
    sculptChibiHead(g, '#e4e0f2', {
        brow: '#3a3054', top: '#6d57a8', mid: '#8c74cc', bot: '#a993e6', hi: '#d6c8ff',
    });

    // 4. Silver-white wavy crown, bangs & flowing back hair
    fillEllipsoid(g, 0, 21, 0.4, 7.6, 5.9, 6.2, (x, y, z) => {
        if (z < -1 && y < 22 && Math.abs(x) <= 5) return null;
        if (y >= 23 && z <= 2 && Math.abs(x) <= 5) return '#ffffff';
        return (x + z) % 3 === 0 ? '#dad5eb' : '#eeecf7';
    });
    for (const side of [-1, 1]) {
        for (let y = 15; y <= 21; y++) {
            g.set(side * 6, y, -3, '#e5e2f2');
            g.set(side * 6, y, -2, '#d5d0e8');
            if (y <= 17) g.set(side * 5, y, -5, '#e8e5f5');
        }
        // Elf ears
        g.set(side * 7, 19, -1, '#ffe2d4');
        g.set(side * 8, 19, -1, '#f5cbb8');
    }
    for (let x = -5; x <= 5; x++) {
        const ax = Math.abs(x);
        const minBangY = ax === 0 ? 19 : ax === 1 ? 20 : ax <= 4 ? 21 : 17;
        for (let y = minBangY; y <= 24; y++) {
            g.set(x, y, -6, y === 23 ? '#ffffff' : '#e6e2f2');
        }
    }
    for (let y = 5; y <= 21; y++) {
        const t = (21 - y) / 16;
        const rx = Math.round(7.4 + Math.sin(t * Math.PI * 0.78) * 2.1);
        const minZ = y >= 15 ? 0 : 2;
        const baseMaxZ = 6 + Math.round(Math.sin(t * Math.PI) * 1.2);
        const tone = y >= 15 ? '#eceaf7' : y >= 9 ? '#d7d3e8' : '#b8b2cf';
        for (let x = -rx; x <= rx; x++) {
            const ax = Math.abs(x);
            if (y === 5 && (ax === 2 || ax === 5 || ax >= 8)) continue;
            const maxZ = Math.min(8, baseMaxZ + Math.round(Math.cos(x * 0.65 + y * 0.3) * 0.7));
            for (let z = minZ; z <= maxZ; z++) {
                if (z < 3 && ax < 6 && y < 14) continue;
                g.set(x, y, z, (x + y) % 4 === 0 ? '#f5f4fc' : tone);
            }
        }
    }

    // 5. Curved silver-lavender dragon horns (y = 25..31) & delicate ahoge
    for (const side of [-1, 1]) {
        const hornPts: readonly (readonly [number, number, number])[] = [
            [4, 25, -1], [4, 26, -1], [5, 26, -1], [5, 27, -1],
            [5, 28, 0], [4, 29, 0], [4, 30, 0], [4, 31, 0],
        ];
        for (let i = 0; i < hornPts.length; i++) {
            const [dx, hy, hz] = hornPts[i];
            const col = i < 3 ? '#c2b9de' : i < 6 ? '#e1dcf2' : '#ffffff';
            g.set(side * dx, hy, hz, col);
            if (i < 5) g.set(side * dx, hy, hz + 1, '#b6add4');
        }
    }
    for (const [ax, ay] of [[0, 26], [0, 27], [1, 28], [2, 29], [1, 30], [0, 30]] as const) {
        g.set(ax, ay, 0, '#f2f0fa');
    }

    // 6. Curled silver dragon tail behind (z = 5..10)
    const tailPts: readonly (readonly [number, number, number])[] = [
        [0, 5, 5], [1, 5, 6], [2, 5, 7], [4, 6, 8], [6, 7, 8], [7, 8, 7], [8, 9, 6], [7, 10, 5],
    ];
    for (let i = 0; i < tailPts.length; i++) {
        const [tx, ty, tz] = tailPts[i];
        const col = i >= 6 ? '#c8b8ff' : '#d5d0e8';
        g.set(tx, ty, tz, col);
        g.set(tx, ty + 1, tz, '#ebe8f7');
    }

    // 7. Cute floating pale-blue ghost buddy beside left shoulder (-X)
    for (let dx = -11; dx <= -9; dx++) {
        for (let dy = 14; dy <= 17; dy++) {
            for (let dz = -1; dz <= 1; dz++) {
                if (dy === 17 && (dx === -11 || dx === -9) && dz !== 0) continue;
                g.set(dx, dy, dz, dy === 14 ? '#a9d5ff' : '#d8eeff', dy >= 16);
            }
        }
    }
    g.set(-10, 16, -2, '#3c4d73');
    g.set(-9, 16, -2, '#3c4d73');

    const V = 0.044;
    return g.buildAtResolution(resolutionScale, V, V, V, 0, -0.5, 0, true);
}

/**
 * 3D voxel mascot hero 小书灵:
 * vibrant warm ginger-orange long hair, sparkling amber eyes, floral hair clip,
 * cream & olive scholar dress with rust-orange sash, holding an open spellbook in front.
 * Front faces -Z, grounded at minPos.y = 0.
 */
export function buildBookGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Taupe scholar shoes & socks (y = 0..4)
    for (const side of [-1, 1]) {
        const bx = side * 2;
        for (let y = 0; y <= 3; y++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (let z = -3; z <= 1; z++) {
                    if (y === 3 && z === -3) continue;
                    if (Math.abs(dx) === 1 && (z === -3 || z === 1) && y >= 1) continue;
                    g.set(bx + dx, y, z, y === 0 ? '#5e4c3e' : y <= 2 ? '#8f7965' : '#cfc2ae');
                }
            }
        }
        g.set(bx, 4, -1, '#ebe2cf');
        g.set(bx, 4, 0, '#ebe2cf');
    }

    // 2. Cream & dark-olive scholar dress with terracotta sash (y = 4..13)
    for (let y = 4; y <= 9; y++) {
        const t = (y - 4) / 5;
        const rx = 6.3 - t * 2.1;
        const rz = 4.9 - t * 1.4;
        for (let x = -6; x <= 6; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                const ax = Math.abs(x);
                if (z < 0 && ax <= 2) {
                    g.set(x, y, z, y === 9 ? '#cc5c2a' : '#f4ecd8');
                } else if (y === 9) {
                    g.set(x, y, z, '#363b2a');
                } else {
                    g.set(x, y, z, (x + y) % 3 === 0 ? '#4d523c' : '#353a2a');
                }
            }
        }
        // Hanging terracotta sash ribbon on front-right
        if (y >= 5 && y <= 8) g.set(-1, y, -4, '#d9652b');
    }
    for (let y = 10; y <= 13; y++) {
        const t = (y - 10) / 3;
        const rx = 5.4 - t * 2.0;
        const rz = 4.2 - t * 1.2;
        for (let x = -5; x <= 5; x++) {
            for (let z = -4; z <= 4; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                g.set(x, y, z, y === 13 ? '#f4ecd8' : z < 0 && Math.abs(x) <= 1 ? '#353a2a' : '#e6dcc5');
            }
        }
    }
    for (const side of [-1, 1]) {
        g.set(side * 5, 10, -2, '#ebe2cf');
        g.set(side * 4, 10, -4, '#ffe4d6');
    }

    // 3. Open 3D spellbook held in front of chest (z = -6..-4, y = 8..12)
    for (let bx = -3; bx <= 3; bx++) {
        for (let by = 8; by <= 11; by++) {
            const isSpine = bx === 0;
            const isCover = Math.abs(bx) === 3 || by === 8;
            g.set(bx, by, -5, isSpine ? '#6e3b1b' : isCover ? '#7d4420' : '#fff7e0');
            if (!isSpine) g.set(bx, by, -6, isCover ? '#6e3b1b' : '#f7e9c4');
        }
    }
    g.set(0, 7, -5, '#e86f30');
    g.set(2, 10, -6, '#ffd452', true);

    // 4. Head & warm amber eyes
    sculptChibiHead(g, '#c95022', {
        brow: '#4a1d0c', top: '#80390c', mid: '#c9761c', bot: '#eba434', hi: '#ffe07d',
    });

    // 5. Lush ginger-orange hair & cream flower hair ornament
    fillEllipsoid(g, 0, 21, 0.4, 7.6, 5.9, 6.2, (x, y, z) => {
        if (z < -1 && y < 22 && Math.abs(x) <= 5) return null;
        if (y >= 23 && z <= 2 && Math.abs(x) <= 5) return '#f28b49';
        return (x + z) % 3 === 0 ? '#de6a31' : '#c95222';
    });
    for (const side of [-1, 1]) {
        for (let y = 14; y <= 21; y++) {
            g.set(side * 6, y, -3, '#d45c26');
            g.set(side * 6, y, -2, '#c44b1d');
            if (y <= 18) g.set(side * 5, y, -5, '#de6a31');
        }
    }
    for (let x = -5; x <= 5; x++) {
        const ax = Math.abs(x);
        const minBangY = ax === 0 ? 19 : ax === 1 ? 20 : ax <= 4 ? 21 : 17;
        for (let y = minBangY; y <= 24; y++) {
            g.set(x, y, -6, y === 23 ? '#f28b49' : '#d45d28');
        }
    }
    for (let y = 5; y <= 21; y++) {
        const t = (21 - y) / 16;
        const rx = Math.round(7.4 + Math.sin(t * Math.PI * 0.72) * 2.0);
        const minZ = y >= 15 ? 0 : 2;
        const baseMaxZ = 6 + Math.round(Math.sin(t * Math.PI) * 1.2);
        const tone = y >= 14 ? '#d45c26' : y >= 9 ? '#c44b1d' : '#a83b14';
        for (let x = -rx; x <= rx; x++) {
            const ax = Math.abs(x);
            if (y === 5 && (ax === 3 || ax >= 8)) continue;
            const maxZ = Math.min(8, baseMaxZ + Math.round(Math.cos(x * 0.6 + y * 0.3) * 0.6));
            for (let z = minZ; z <= maxZ; z++) {
                if (z < 3 && ax < 6 && y < 14) continue;
                g.set(x, y, z, (x + y) % 4 === 0 ? '#e8783c' : tone);
            }
        }
    }
    // Cream-and-amber floral clip on screen-right (-X)
    for (let dy = 21; dy <= 24; dy++) {
        g.set(-7, dy, -2, dy === 22 || dy === 23 ? '#fff5dc' : '#d9c49e');
        g.set(-8, dy, -1, dy === 22 ? '#ffd452' : '#f2e4c4');
    }

    const V = 0.044;
    return g.buildAtResolution(resolutionScale, V, V, V, 0, -0.5, 0, true);
}

/**
 * 3D voxel mascot hero 星瞳猫:
 * periwinkle-blue to orchid-pink gradient wavy hair, fluffy cat ears,
 * heterochromia crimson & gold eyes, glowing cyan star hairpin, dark starlight dress & curled cat tail.
 * Front faces -Z, grounded at minPos.y = 0.
 */
export function buildCatGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Dark boots & white-cuffed lilac socks (y = 0..4)
    for (const side of [-1, 1]) {
        const bx = side * 2;
        for (let y = 0; y <= 3; y++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (let z = -3; z <= 1; z++) {
                    if (y === 3 && z === -3) continue;
                    if (Math.abs(dx) === 1 && (z === -3 || z === 1) && y >= 1) continue;
                    g.set(bx + dx, y, z, y === 0 ? '#1b1838' : y <= 2 ? '#312c5c' : '#f0ecff');
                }
            }
        }
        g.set(bx, 4, -1, '#ffe4d6');
        g.set(bx, 4, 0, '#ffe4d6');
    }

    // 2. Dark starlight gothic skirt & top with lavender ribbons (y = 5..13)
    for (let y = 5; y <= 9; y++) {
        const t = (y - 5) / 4;
        const rx = 6.0 - t * 2.0;
        const rz = 4.6 - t * 1.4;
        for (let x = -6; x <= 6; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                if (y === 5 && r2 > 0.70) {
                    g.set(x, y, z, '#dcd4ff');
                } else {
                    g.set(x, y, z, (x + y) % 3 === 0 ? '#3a3469' : '#232045');
                }
            }
        }
    }
    for (let y = 10; y <= 13; y++) {
        const t = (y - 10) / 3;
        const rx = 5.2 - t * 1.9;
        const rz = 4.0 - t * 1.2;
        for (let x = -5; x <= 5; x++) {
            for (let z = -4; z <= 4; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                g.set(x, y, z, y === 12 && z < 0 && Math.abs(x) <= 1 ? '#7ae8ff' : '#28254d');
            }
        }
    }
    g.set(0, 12, -4, '#7ae8ff', true);
    for (const side of [-1, 1]) {
        g.set(side * 5, 10, -1, '#dcd4ff');
        g.set(side * 5, 9, -1, '#ffe4d6');
    }

    // 3. Head with iconic heterochromia eyes (crimson-rose left, golden-amber right)
    sculptChibiHead(
        g,
        '#6e7ee6',
        { brow: '#2e1638', top: '#8f1745', mid: '#d12c66', bot: '#ff6699', hi: '#ffc2d6' },
        { brow: '#2e1638', top: '#8c5210', mid: '#d48d1e', bot: '#f5be3b', hi: '#fff0a6' },
    );

    // 4. Periwinkle-to-orchid gradient wavy hair & cyan star hairpin
    fillEllipsoid(g, 0, 21, 0.4, 7.5, 5.8, 6.1, (x, y, z) => {
        if (z < -1 && y < 22 && Math.abs(x) <= 5) return null;
        if (y >= 23 && z <= 2 && Math.abs(x) <= 5) return '#8fa2ff';
        return (x + z) % 3 === 0 ? '#7c8af0' : '#6b79e3';
    });
    for (const side of [-1, 1]) {
        for (let y = 13; y <= 21; y++) {
            const col = y >= 17 ? '#7985eb' : '#ba75eb';
            g.set(side * 6, y, -3, col);
            g.set(side * 6, y, -2, col);
            if (y <= 17) g.set(side * 5, y, -5, '#c97ef0');
        }
    }
    for (let x = -5; x <= 5; x++) {
        const ax = Math.abs(x);
        const minBangY = ax === 0 ? 19 : ax === 1 ? 20 : ax <= 4 ? 21 : 17;
        for (let y = minBangY; y <= 24; y++) {
            g.set(x, y, -6, y === 23 ? '#98abff' : '#7a87ed');
        }
    }
    for (let y = 5; y <= 21; y++) {
        const t = (21 - y) / 16;
        const rx = Math.round(7.4 + Math.sin(t * Math.PI * 0.78) * 2.2);
        const minZ = y >= 15 ? 0 : 2;
        const baseMaxZ = 6 + Math.round(Math.sin(t * Math.PI) * 1.3);
        const tone = y >= 16 ? '#7080e6' : y >= 11 ? '#9e70e6' : '#d67ae8';
        for (let x = -rx; x <= rx; x++) {
            const ax = Math.abs(x);
            if (y === 5 && (ax === 2 || ax === 5 || ax >= 8)) continue;
            const maxZ = Math.min(8, baseMaxZ + Math.round(Math.cos(x * 0.7 + y * 0.35) * 0.8));
            for (let z = minZ; z <= maxZ; z++) {
                if (z < 3 && ax < 6 && y < 14) continue;
                g.set(x, y, z, (x + y) % 4 === 0 && y < 12 ? '#eda1ff' : tone);
            }
        }
    }

    // Cyan 4-point star hairpin on screen-right (-X)
    g.set(-5, 23, -5, '#64f5ff', true);
    g.set(-5, 24, -5, '#c2fdff', true);
    g.set(-5, 22, -5, '#64f5ff', true);
    g.set(-4, 23, -5, '#64f5ff', true);
    g.set(-6, 23, -4, '#64f5ff', true);

    // 5. Fluffy 3D cat ears with pink inner triangles (y = 25..30) & ahoge
    for (const side of [-1, 1]) {
        for (let dy = 0; dy <= 5; dy++) {
            const span = dy <= 1 ? 2 : dy <= 3 ? 1 : 0;
            for (let dx = -span; dx <= span; dx++) {
                const ex = side * (5 + dx);
                g.set(ex, 25 + dy, -1, dy >= 1 && dy <= 3 && dx === 0 ? '#ffb6c8' : '#6c7ae0');
                g.set(ex, 25 + dy, 0, '#5a68cc');
                if (dy <= 2) g.set(ex, 25 + dy, 1, '#5a68cc');
            }
        }
    }
    for (const [ax, ay] of [[0, 26], [0, 27], [1, 28], [2, 29], [3, 29], [3, 28]] as const) {
        g.set(ax, ay, 0, '#7c8af0');
    }

    // 6. Curled gradient cat tail sweeping out behind
    const tailPts: readonly (readonly [number, number, number])[] = [
        [0, 6, 5], [-2, 6, 6], [-4, 6, 7], [-6, 7, 7], [-7, 8, 6], [-8, 10, 5], [-7, 11, 4],
    ];
    for (let i = 0; i < tailPts.length; i++) {
        const [tx, ty, tz] = tailPts[i];
        const col = i >= 4 ? '#d97ceb' : '#7b87eb';
        g.set(tx, ty, tz, col);
        g.set(tx, ty + 1, tz, i >= 4 ? '#eda1ff' : '#9678eb');
    }

    const V = 0.044;
    return g.buildAtResolution(resolutionScale, V, V, V, 0, -0.5, 0, true);
}

/**
 * 3D voxel mascot hero 金斧姬:
 * honey-blonde wavy hair with large curved ahoge, dark ribbon knots, sapphire-blue eyes,
 * black-and-crimson gothic battle dress with gold trim, and a giant black-and-gold double battleaxe.
 * Front faces -Z, grounded at minPos.y = 0.
 */
export function buildAxeGeometry(resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    const g = new VoxelGrid();

    // 1. Black gothic boots with crimson trim (y = 0..4)
    for (const side of [-1, 1]) {
        const bx = side * 2;
        for (let y = 0; y <= 3; y++) {
            for (let dx = -1; dx <= 1; dx++) {
                for (let z = -3; z <= 1; z++) {
                    if (y === 3 && z === -3) continue;
                    if (Math.abs(dx) === 1 && (z === -3 || z === 1) && y >= 1) continue;
                    g.set(bx + dx, y, z, y === 0 ? '#141118' : y === 3 ? '#8c1d2e' : '#26212b');
                }
            }
        }
        g.set(bx, 4, -1, '#ffe4d6');
        g.set(bx, 4, 0, '#ffe4d6');
    }

    // 2. Black-and-crimson pleated battle dress with gold waist belt (y = 4..13)
    for (let y = 4; y <= 9; y++) {
        const t = (y - 4) / 5;
        const rx = 6.3 - t * 2.1;
        const rz = 4.9 - t * 1.5;
        for (let x = -6; x <= 6; x++) {
            for (let z = -5; z <= 5; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                if (y === 4 || (y === 5 && r2 > 0.72)) {
                    g.set(x, y, z, '#9e1f34');
                } else if (y === 9) {
                    g.set(x, y, z, z < 0 && Math.abs(x) <= 2 ? '#f0c048' : '#1d1924');
                } else {
                    g.set(x, y, z, (x + y) % 3 === 0 ? '#2f2938' : '#1c1821');
                }
            }
        }
    }
    for (let y = 10; y <= 13; y++) {
        const t = (y - 10) / 3;
        const rx = 5.4 - t * 2.0;
        const rz = 4.2 - t * 1.2;
        for (let x = -5; x <= 5; x++) {
            for (let z = -4; z <= 4; z++) {
                const r2 = (x / rx) ** 2 + (z / rz) ** 2;
                if (r2 > 1.0) continue;
                g.set(x, y, z, y === 13 ? '#b8253d' : z < 0 && x === 0 ? '#f0c048' : '#231e29');
            }
        }
    }
    for (const side of [-1, 1]) {
        g.set(side * 5, 10, -1, '#9e1f34');
        g.set(side * 5, 9, -1, '#ffe4d6');
    }

    // 3. Head & sapphire-blue sparkling eyes
    sculptChibiHead(g, '#e6b24c', {
        brow: '#332210', top: '#13317a', mid: '#1d58c4', bot: '#3ea4ff', hi: '#9ce0ff',
    });

    // 4. Voluminous honey-blonde wavy hair, black ribbon bows & large golden ahoge
    fillEllipsoid(g, 0, 21, 0.4, 7.6, 5.9, 6.2, (x, y, z) => {
        if (z < -1 && y < 22 && Math.abs(x) <= 5) return null;
        if (y >= 23 && z <= 2 && Math.abs(x) <= 5) return '#ffe38f';
        return (x + z) % 3 === 0 ? '#f5c762' : '#e0a53f';
    });
    for (const side of [-1, 1]) {
        for (let y = 13; y <= 21; y++) {
            g.set(side * 6, y, -3, '#edb953');
            g.set(side * 6, y, -2, '#db9e39');
            if (y <= 18) g.set(side * 5, y, -5, '#f5c969');
        }
        // Dark obsidian ribbon bows near upper temples
        for (let dx = 5; dx <= 7; dx++) {
            g.set(side * dx, 24, -2, '#211c26');
            g.set(side * dx, 25, -1, '#2d2633');
        }
        g.set(side * 6, 24, -3, '#f0c048');
    }
    for (let x = -5; x <= 5; x++) {
        const ax = Math.abs(x);
        const minBangY = ax === 0 ? 19 : ax === 1 ? 20 : ax <= 4 ? 21 : 17;
        for (let y = minBangY; y <= 24; y++) {
            g.set(x, y, -6, y === 23 ? '#ffe494' : '#f2c15c');
        }
    }
    for (let y = 5; y <= 21; y++) {
        const t = (21 - y) / 16;
        const rx = Math.round(7.5 + Math.sin(t * Math.PI * 0.78) * 2.2);
        const minZ = y >= 15 ? 0 : 2;
        const baseMaxZ = 6 + Math.round(Math.sin(t * Math.PI) * 1.3);
        const tone = y >= 14 ? '#f2c15c' : y >= 9 ? '#e0a53f' : '#c98d2e';
        for (let x = -rx; x <= rx; x++) {
            const ax = Math.abs(x);
            if (y === 5 && (ax === 2 || ax === 5 || ax >= 8)) continue;
            const maxZ = Math.min(8, baseMaxZ + Math.round(Math.cos(x * 0.65 + y * 0.3) * 0.8));
            for (let z = minZ; z <= maxZ; z++) {
                if (z < 3 && ax < 6 && y < 14) continue;
                g.set(x, y, z, (x + y) % 4 === 0 ? '#ffe085' : tone);
            }
        }
    }
    // Large golden curved ahoge (y = 26..32)
    const ahogePts: readonly (readonly [number, number])[] = [
        [0, 26], [0, 27], [1, 28], [2, 29], [3, 31], [4, 31], [5, 31], [6, 30], [6, 29], [5, 28],
    ];
    for (let i = 0; i < ahogePts.length; i++) {
        const [ax, ay] = ahogePts[i];
        g.set(ax, ay, 0, i >= 4 && i <= 7 ? '#ffe38f' : '#ebba54');
        if (i < 8) g.set(ax, ay, 1, '#d99e38');
    }

    // 5. Giant black-and-gold double-headed battleaxe held on screen-right (-X)
    const axX = -9;
    const axZ = -2;
    // Long handle shaft (y = 6..24)
    for (let y = 6; y <= 24; y++) {
        const grip = y === 6 || y === 10 || y === 17 || y === 24;
        g.set(axX, y, axZ, grip ? '#f0c048' : '#26212c');
        g.set(axX, y, axZ + 1, grip ? '#d9a432' : '#1b1721');
    }
    // Broad sculpted double axe blades (y = 17..24, x = -13..-6)
    for (let y = 17; y <= 24; y++) {
        const edge = y === 17 || y === 24;
        const flare = Math.abs(y - 20.5) >= 2.2 ? 4 : 3;
        for (let dx = -flare; dx <= flare - 1; dx++) {
            const x = axX + dx;
            if (x >= -6) continue;
            const isSharp = Math.abs(dx) >= flare - 1 || edge;
            const col = isSharp ? '#ffe07d' : '#241f2b';
            g.set(x, y, axZ, col, isSharp && edge);
            if (!isSharp) g.set(x, y, axZ + 1, '#1a1620');
        }
    }
    // Glowing silver-gold axe core gem
    g.set(axX - 1, 20, axZ - 1, '#fff6cc', true);
    g.set(axX - 1, 21, axZ - 1, '#ffd452', true);

    const V = 0.044;
    return g.buildAtResolution(resolutionScale, V, V, V, 0, -0.5, 0, true);
}

/** Build the 3D voxel model for any mascot hero id ('fish' | 'dragon' | 'book' | 'cat' | 'axe'). */
export function buildHeroVoxelGeometry(heroId: string, resolutionScale: 1 | 2 | 4 = 1): VoxelGeometryData {
    switch (heroId) {
        case 'dragon':
        case 'chatgpt-dragon':
            return buildDragonGeometry(resolutionScale);
        case 'book':
        case 'claude-book':
            return buildBookGeometry(resolutionScale);
        case 'cat':
        case 'gemini-cat':
            return buildCatGeometry(resolutionScale);
        case 'axe':
        case 'grok-axe':
            return buildAxeGeometry(resolutionScale);
        case 'fish':
        default:
            return buildFishGeometry(resolutionScale);
    }
}

/**
 * Lightweight half-resolution (V = 0.088) LOD voxel mesh for mid/far-distance 飞飞鼠 swarms.
 * Preserves exact silhouette, height (~1.23m, grounded at y = 0), pear belly, dark glasses,
 * flat cap, ears, and curled tail while cutting triangle count by ~88%.
 */
export function buildSquirrelLodGeometry(): VoxelGeometryData {
    const g = new VoxelGrid();

    // Feet (y = 0)
    for (const side of [-1, 1]) {
        g.set(side * 2, 0, -1, '#6e6866');
        g.set(side * 2, 0, 0, '#6e6866');
    }

    // Plump pear body & cream belly (y = 1..7)
    for (let y = 1; y <= 7; y++) {
        const rx = y <= 4 ? 4.2 : y <= 6 ? 3.5 : 2.8;
        const rz = y <= 4 ? 3.4 : y <= 6 ? 2.9 : 2.4;
        for (let x = -4; x <= 4; x++) {
            for (let z = -3; z <= 3; z++) {
                if ((x / rx) ** 2 + (z / rz) ** 2 > 1.0) continue;
                const isBelly = z <= -1 && Math.abs(x) <= 2 && y >= 1 && y <= 6;
                g.set(x, y, z, isBelly ? '#f5e6d8' : z >= 2 ? '#666260' : '#85807d');
            }
        }
    }
    g.set(0, 5, -3, '#5e5857');

    // Round head, snout, glasses & eyes (y = 8..11)
    fillEllipsoid(g, 0, 9.5, 0, 3.2, 2.5, 2.8, (x, y, z) => {
        if (z <= -2 && Math.abs(x) <= 2 && y >= 8 && y <= 10) return '#f5e6d8';
        return z >= 2 ? '#666260' : '#878380';
    });
    g.set(-1, 8, -3, '#f5e6d8');
    g.set(0, 8, -3, '#6b6665');
    g.set(1, 8, -3, '#f5e6d8');
    for (const side of [-1, 1]) {
        g.set(side, 10, -3, '#24201e');
        g.set(side * 2, 10, -3, '#24201e');
        g.set(side, 9, -3, '#ffffff');
        g.set(side * 2, 9, -3, '#24201e');
    }
    g.set(0, 10, -3, '#24201e');

    // Flat cap & ears (y = 11..13)
    for (let x = -3; x <= 3; x++) {
        for (let z = -3; z <= 3; z++) {
            if (Math.abs(x) === 3 && Math.abs(z) === 3) continue;
            g.set(x, 11, z, '#29282c');
            if (Math.abs(x) <= 2 && Math.abs(z) <= 2) g.set(x, 12, z, '#353438');
        }
    }
    g.set(-1, 11, -3, '#18171a');
    g.set(0, 11, -3, '#18171a');
    g.set(1, 11, -3, '#18171a');
    g.set(-2, 13, 0, '#7a7673');
    g.set(2, 13, 0, '#7a7673');

    // Fluffy tail behind (+Z, y = 2..6)
    for (let y = 2; y <= 6; y++) {
        const tz = y <= 3 ? 3 : 4;
        g.set(0, y, tz, '#7c7774');
        g.set(-1, y, tz, '#7c7774');
        g.set(1, y, tz, '#7c7774');
    }

    const V = 0.088;
    return g.build(V, V, V, 0, -0.5, 0, true);
}

/**
 * Lightweight half-resolution (V = 0.088) LOD voxel mesh for 0.48x squad follower heroes.
 * Preserves each hero's signature hair/dress palette and headgear silhouette while cutting vertices ~85%.
 */
export function buildHeroLodGeometry(heroId: string): VoxelGeometryData {
    const g = new VoxelGrid();
    const palette = (() => {
        switch (heroId) {
            case 'dragon':
            case 'chatgpt-dragon':
                return { boot: '#696682', skirt: '#edeaf7', trim: '#c8b8ff', hair: '#e6e2f2', hairTip: '#b8b2cf', accent: '#ffffff', tag: 'dragon' as const };
            case 'book':
            case 'claude-book':
                return { boot: '#5e4c3e', skirt: '#353a2a', trim: '#f4ecd8', hair: '#d45c26', hairTip: '#a83b14', accent: '#f28b49', tag: 'book' as const };
            case 'cat':
            case 'gemini-cat':
                return { boot: '#1b1838', skirt: '#232045', trim: '#dcd4ff', hair: '#7080e6', hairTip: '#d67ae8', accent: '#64f5ff', tag: 'cat' as const };
            case 'axe':
            case 'grok-axe':
                return { boot: '#141118', skirt: '#1c1821', trim: '#9e1f34', hair: '#f2c15c', hairTip: '#d99e38', accent: '#ffe07d', tag: 'axe' as const };
            case 'fish':
            default:
                return { boot: '#1b2452', skirt: '#1e295c', trim: '#f4f7ff', hair: '#263575', hairTip: '#3bb8ff', accent: '#ffd452', tag: 'fish' as const };
        }
    })();

    for (const side of [-1, 1]) {
        g.set(side, 0, -1, palette.boot);
        g.set(side, 0, 0, palette.boot);
        g.set(side, 1, 0, palette.boot);
    }
    for (let y = 2; y <= 6; y++) {
        const r = y <= 3 ? 3.1 : 2.4;
        for (let x = -3; x <= 3; x++) {
            for (let z = -2; z <= 2; z++) {
                if ((x / r) ** 2 + (z / 2.3) ** 2 > 1.0) continue;
                g.set(x, y, z, y === 2 || (z < 0 && Math.abs(x) <= 1) ? palette.trim : palette.skirt);
            }
        }
    }
    fillEllipsoid(g, 0, 10, 0, 3.6, 2.9, 3.0, (x, y, z) => {
        if (z <= -2 && Math.abs(x) <= 2 && y >= 8 && y <= 10) return '#ffe5d6';
        return palette.hair;
    });
    for (let y = 3; y <= 10; y++) {
        for (let x = -3; x <= 3; x++) {
            g.set(x, y, 2, y <= 5 ? palette.hairTip : palette.hair);
            if (Math.abs(x) <= 2) g.set(x, y, 3, y <= 6 ? palette.hairTip : palette.hair);
        }
    }
    if (palette.tag === 'fish') {
        g.set(-2, 13, -1, palette.trim);
        g.set(-2, 14, -1, palette.skirt);
        g.set(-2, 13, -2, palette.accent);
        g.set(1, 13, 0, palette.hair);
        g.set(2, 14, 0, palette.hair);
    } else if (palette.tag === 'dragon') {
        g.set(-2, 13, 0, palette.accent);
        g.set(2, 13, 0, palette.accent);
    } else if (palette.tag === 'cat') {
        g.set(-2, 13, 0, palette.hair);
        g.set(2, 13, 0, palette.hair);
    } else if (palette.tag === 'axe') {
        for (let y = 4; y <= 11; y++) g.set(-4, y, -1, y >= 8 ? palette.accent : '#241f2b');
    } else {
        g.set(-1, 5, -3, '#fff7e0');
        g.set(1, 5, -3, '#fff7e0');
    }

    const V = 0.088;
    return g.build(V, V, V, 0, -0.5, 0, true);
}

/**
 * 3D voxel meme weapon 「不烧心」 (Cryo-Cooled Calm Rifle):
 * hollow triangle navy/silver buttstock, round blue cooling dial on receiver,
 * glowing ice-cyan top coolant tank on twin brackets, ribbed silver radiator shrouds,
 * and a 4-blade frost crystal cross muzzle at -X. Grounded at minPos.y = 0.
 */
