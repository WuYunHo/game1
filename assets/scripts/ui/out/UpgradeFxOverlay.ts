import type { DrawCommand } from '../combat/ZombieGatePresentation';
import type { HeroViewportRect, UpgradeCelebrationState } from './OutOfMatchTypes';
import { UI_THEME } from '../UiTheme';
import { COLORS, CYBER, clamp01, lerp, shadowText } from './OutOfMatchWidgets';

function hash01(seed: number): number {
    const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
}

/**
 * Exaggerated, gorgeous multi-phase celebration overlay for Hero / Weapon Upgrade,
 * Unlock, and Core Awakening. Pure DrawCommand output so Cocos 2D and Canvas preview
 * share the exact same dramatic visuals without blocking rapid button taps.
 */
export function drawUpgradeCelebrationFx(
    cmds: DrawCommand[],
    fx: UpgradeCelebrationState | null | undefined,
    vp: HeroViewportRect,
    playH: number,
) {
    if (!fx) return;
    const dur = Math.max(0.25, fx.duration);
    const t = clamp01(fx.elapsed / dur);
    if (t >= 1) return;

    const isAwaken = fx.kind === 'hero-awaken' || fx.kind === 'weapon-awaken';
    const isUnlock = fx.kind === 'weapon-unlock' || fx.kind === 'hero-unlock';
    const primary = isAwaken ? '#e0aaff' : fx.accent || CYBER.gold;
    const secondary = isAwaken ? CYBER.cyan : (isUnlock ? CYBER.gold : CYBER.cyan);
    const tertiary = isAwaken ? '#ff4da6' : CYBER.gold;
    const cx = vp.x;
    const cy = vp.y0 + vp.h * 0.50;
    const pedY = vp.y1 - 24;
    const burst = fx.burstId;

    // 1. Impact Screen Flash Veil + Cyber Perimeter Power Surge (0.00 -> 0.28)
    if (t < 0.30) {
        const flashA = Math.pow(1 - t / 0.30, 1.7) * (isAwaken ? 0.68 : 0.46);
        cmds.push({
            id: 'upfx-flash',
            kind: 'rect',
            x: 360,
            y: playH * 0.5,
            w: 720,
            h: playH,
            fill: isAwaken ? '#f3d9ff' : '#fff8dc',
            alpha: flashA,
            radius: 0,
        });
    }

    // Glowing vertical side energy rails along viewport edges
    const edgeA = Math.sin(Math.min(1, t * 1.35) * Math.PI) * (isAwaken ? 0.82 : 0.58);
    if (edgeA > 0.02) {
        const railW = isAwaken ? 10 : 7;
        cmds.push({ id: 'upfx-edge-l', kind: 'rect', x: railW * 0.5, y: playH * 0.5, w: railW, h: playH, fill: primary, alpha: edgeA * 0.55 });
        cmds.push({ id: 'upfx-edge-r', kind: 'rect', x: 720 - railW * 0.5, y: playH * 0.5, w: railW, h: playH, fill: secondary, alpha: edgeA * 0.55 });
        cmds.push({ id: 'upfx-edge-li', kind: 'rect', x: 2, y: playH * 0.5, w: 3, h: playH, fill: '#ffffff', alpha: edgeA * 0.85 });
        cmds.push({ id: 'upfx-edge-ri', kind: 'rect', x: 718, y: playH * 0.5, w: 3, h: playH, fill: '#ffffff', alpha: edgeA * 0.85 });
    }

    // 2. Skyward Ascension Plasma Pillar surging through the showcase stage (0.00 -> 0.72)
    if (t < 0.78) {
        const beamU = t / 0.78;
        const beamFade = beamU < 0.14 ? beamU / 0.14 : Math.pow(1 - (beamU - 0.14) / 0.86, 1.35);
        const pulse = 1 + Math.sin(fx.elapsed * 28) * 0.12;
        const beamH = Math.max(vp.h + 180, 520);
        const beamY = pedY - beamH * 0.45;
        const outerW = Math.round((isAwaken ? 270 : 210) * (0.55 + beamFade * 0.65) * pulse);
        const midW = Math.round(outerW * 0.52);
        const coreW = Math.round(outerW * 0.22);

        cmds.push({
            id: 'upfx-beam-outer',
            kind: 'rect',
            x: cx,
            y: beamY,
            w: outerW,
            h: beamH,
            fill: primary,
            alpha: beamFade * (isAwaken ? 0.34 : 0.24),
        });
        cmds.push({
            id: 'upfx-beam-mid',
            kind: 'rect',
            x: cx,
            y: beamY,
            w: midW,
            h: beamH,
            fill: secondary,
            alpha: beamFade * 0.42,
        });
        cmds.push({
            id: 'upfx-beam-core',
            kind: 'rect',
            x: cx,
            y: beamY,
            w: coreW,
            h: beamH,
            fill: '#ffffff',
            alpha: beamFade * 0.72,
        });

        // Soft circular arcane magic rune & radial pedestal bloom
        cmds.push({
            id: 'upfx-ped-glow',
            kind: 'image',
            asset: 'ui-glow-radial',
            x: cx,
            y: pedY,
            w: Math.round((isAwaken ? 460 : 380) * (0.7 + beamFade * 0.45)),
            h: Math.round((isAwaken ? 136 : 112) * (0.7 + beamFade * 0.4)),
            tint: primary,
            alpha: beamFade * 0.62,
        });
        cmds.push({
            id: 'upfx-ped-core',
            kind: 'image',
            asset: 'ui-floor-rune',
            x: cx,
            y: pedY,
            w: Math.round(270 * (0.72 + beamFade * 0.35)),
            h: Math.round(118 * (0.72 + beamFade * 0.35)),
            tint: isAwaken ? UI_THEME.awakenBright : UI_THEME.brightGold,
            alpha: beamFade * 0.85,
        });
    }

    // 3. Rotating Sunburst Laser Rays radiating from showcase center (0.00 -> 0.85)
    if (t < 0.88) {
        const rayU = t / 0.88;
        const rayFade = rayU < 0.12 ? rayU / 0.12 : Math.pow(1 - (rayU - 0.12) / 0.88, 1.45);
        const rayCount = isAwaken ? 20 : 16;
        const spin = fx.elapsed * (isAwaken ? 1.85 : 1.35) + burst * 0.7;
        for (let i = 0; i < rayCount; i++) {
            const ang = spin + (i / rayCount) * Math.PI * 2;
            const innerR = 24 + rayU * 48;
            const lenBoost = i % 2 === 0 ? 1.0 : 0.66;
            const outerR = innerR + lerp(120, isAwaken ? 370 : 300, Math.min(1, rayU * 1.9)) * lenBoost;
            const x1 = cx + Math.cos(ang) * innerR;
            const y1 = cy + Math.sin(ang) * innerR;
            const x2 = cx + Math.cos(ang) * outerR;
            const y2 = cy + Math.sin(ang) * outerR;
            const stroke = i % 4 === 0
                ? '#ffffff'
                : i % 4 === 1
                    ? primary
                    : i % 4 === 2
                        ? secondary
                        : tertiary;
            cmds.push({
                id: `upfx-ray-${i}`,
                kind: 'line',
                x: Math.round(x1),
                y: Math.round(y1),
                x2: Math.round(x2),
                y2: Math.round(y2),
                stroke,
                line: i % 2 === 0 ? (isAwaken ? 4.5 : 3.5) : 2.2,
                alpha: rayFade * (i % 2 === 0 ? 0.86 : 0.62),
            });
        }
    }

    // 4. Staggered Circular Hollow Energy Shockwave Rings
    const ringCount = isAwaken ? 4 : 3;
    for (let r = 0; r < ringCount; r++) {
        const delay = r * 0.085;
        if (t < delay) continue;
        const ru = clamp01((t - delay) / 0.58);
        if (ru >= 1) continue;
        const ease = 1 - Math.pow(1 - ru, 2.6);
        const diam = Math.round(lerp(56, isAwaken ? 660 : 540, ease));
        const rcy = r % 2 === 0 ? cy : pedY;
        const col = r === 0 ? '#ffffff' : r === 1 ? primary : r === 2 ? secondary : tertiary;
        cmds.push({
            id: `upfx-ring-${r}`,
            kind: 'arc',
            pie: false,
            x: cx,
            y: rcy,
            w: diam,
            h: diam,
            startAngle: 0,
            endAngle: Math.PI * 2,
            stroke: col,
            line: Math.max(2, (1 - ru) * (isAwaken ? 8 : 6)),
            alpha: (1 - ru) * (isAwaken ? 0.72 : 0.56),
        });
    }

    // 5. Batched Explosive Sparks + Spiraling Double-Helix Embers + Twinkling Pixel Stars
    const particleCmds: DrawCommand[] = [];
    const sparkCount = isAwaken ? 38 : 28;
    for (let i = 0; i < sparkCount; i++) {
        const h1 = hash01(burst * 97 + i * 13.7);
        const h2 = hash01(burst * 53 + i * 29.3);
        const h3 = hash01(burst * 19 + i * 41.1);
        const delay = h3 * 0.10;
        const pu = clamp01((t - delay) / (0.82 - h3 * 0.18));
        if (pu <= 0 || pu >= 1) continue;
        const ang = (i / sparkCount) * Math.PI * 2 + (h1 - 0.5) * 0.45;
        const speed = lerp(170, isAwaken ? 460 : 370, h2);
        const drag = 1 - Math.pow(1 - pu, 2.2);
        const px = cx + Math.cos(ang) * speed * drag;
        const py = cy + Math.sin(ang) * speed * drag * 0.86 + pu * pu * 115 - pu * 55;
        const sz = Math.max(3, Math.round(lerp(isAwaken ? 14 : 11, 2, pu) * (0.65 + h1 * 0.7)));
        const col = i % 4 === 0 ? '#ffffff' : i % 4 === 1 ? primary : i % 4 === 2 ? secondary : tertiary;
        particleCmds.push({
            id: `upfx-sp-${i}`,
            kind: 'rect',
            x: Math.round(px),
            y: Math.round(py),
            w: sz,
            h: sz,
            fill: col,
            radius: 0,
        });
    }

    // Spiraling ascending helix energy orbs climbing from pedestal to sky
    const helixCount = isAwaken ? 18 : 12;
    for (let i = 0; i < helixCount; i++) {
        const phase = (t * 1.4 + i / helixCount) % 1;
        if (t > 0.92) continue;
        const strand = i % 2 === 0 ? 0 : Math.PI;
        const theta = phase * Math.PI * 4.5 + strand + fx.elapsed * 3.5;
        const radius = lerp(150, 32, phase) * (isAwaken ? 1.15 : 1.0);
        const px = cx + Math.cos(theta) * radius;
        const py = lerp(pedY + 12, vp.y0 - 20, phase);
        const sz = Math.max(4, Math.round(lerp(11, 4, phase) * (1 - t * 0.6)));
        particleCmds.push({
            id: `upfx-hx-${i}`,
            kind: 'rect',
            x: Math.round(px),
            y: Math.round(py),
            w: sz,
            h: sz,
            fill: i % 3 === 0 ? '#ffffff' : (i % 2 === 0 ? primary : secondary),
            radius: 0,
        });
    }

    // Pop-in 4-point pixel stars twinkling around the showcase
    const starCount = isAwaken ? 12 : 8;
    for (let i = 0; i < starCount; i++) {
        const h1 = hash01(burst * 31 + i * 17.3);
        const h2 = hash01(burst * 71 + i * 23.9);
        const startT = 0.05 + h1 * 0.35;
        const su = clamp01((t - startT) / 0.48);
        if (su <= 0 || su >= 1) continue;
        const env = Math.sin(su * Math.PI);
        const sx = Math.round(cx + (h1 - 0.5) * 440);
        const sy = Math.round(cy + (h2 - 0.5) * Math.min(280, vp.h * 0.78) - su * 28);
        const arm = Math.max(4, Math.round(env * (isAwaken ? 22 : 16)));
        const thick = Math.max(2, Math.round(arm * 0.24));
        const col = i % 3 === 0 ? '#ffffff' : i % 3 === 1 ? CYBER.gold : secondary;
        particleCmds.push(
            { id: `upfx-sth-${i}`, kind: 'rect', x: sx, y: sy, w: arm * 2, h: thick, fill: col, radius: 0 },
            { id: `upfx-stv-${i}`, kind: 'rect', x: sx, y: sy, w: thick, h: arm * 2, fill: col, radius: 0 },
        );
    }

    if (particleCmds.length > 0) {
        cmds.push({
            id: 'upfx-particles',
            kind: 'graphicsBatch',
            fill: `upfx:${burst}:${Math.round(fx.elapsed * 60)}`,
            graphicsCommands: particleCmds,
        });
    }

    // 6. Dramatic Elastic Celebration Banner + Level Transition + Rising Stat Callout
    const bannerCx = 360;
    const bannerIn = clamp01(t / 0.14);
    const bannerOut = t > 0.78 ? clamp01((t - 0.78) / 0.22) : 0;
    const bannerAlpha = bannerIn * (1 - bannerOut);
    if (bannerAlpha > 0.03) {
        // Overshoot elastic scale bounce on entry
        const overshoot = bannerIn < 1
            ? 0.55 + 0.60 * Math.sin(bannerIn * Math.PI * 0.72)
            : 1.0;
        const driftY = Math.round((1 - bannerIn) * 28 - bannerOut * 26);
        const bannerY = Math.round(vp.y1 - Math.min(82, vp.h * 0.22)) + driftY;
        const bannerW = Math.round(Math.min(640, (isAwaken ? 580 : 532) * overshoot));
        const bannerH = Math.round((isAwaken ? 98 : 88) * Math.min(1.08, overshoot));

        // Soft radiant glow behind ornate 9-slice celebration plaque
        cmds.push({
            id: 'upfx-ban-aura',
            kind: 'image',
            asset: 'ui-glow-radial',
            x: bannerCx,
            y: bannerY,
            w: bannerW + 140,
            h: bannerH + 96,
            tint: primary,
            alpha: bannerAlpha * (isAwaken ? 0.56 : 0.42),
        });

        cmds.push({
            id: 'upfx-ban-body',
            kind: 'image',
            asset: isAwaken ? 'ui-panel-modal-awaken' : 'ui-panel-modal-gold',
            x: bannerCx,
            y: bannerY,
            w: bannerW,
            h: bannerH,
            alpha: bannerAlpha,
        });

        // Crisp all-around outlined headline text (zero chromatic glitch noise)
        const titleSize = Math.round((isAwaken ? 27 : 24) * Math.min(1.12, overshoot));
        const titleY = bannerY - Math.round(bannerH * 0.24);
        cmds.push({
            id: 'upfx-title',
            kind: 'text',
            x: bannerCx,
            y: titleY,
            text: fx.title,
            size: titleSize,
            bold: true,
            fill: '#fff9e6',
            outline: UI_THEME.inkBlack,
            outlineWidth: 3.5,
            alpha: bannerAlpha,
        });

        // Level transition + stat delta
        shadowText(cmds, 'upfx-sub', bannerCx, bannerY + 6, fx.subtitle, 19, isAwaken ? COLORS.awakenHi : CYBER.gold, bannerAlpha);
        shadowText(cmds, 'upfx-stat', bannerCx, bannerY + Math.round(bannerH * 0.32), `▲ ${fx.statPopup}`, 15, COLORS.goodBright, bannerAlpha);
    }

    // 7. Secondary Floating "+UP!" Callout rising cleanly near the top of the showcase
    if (t > 0.06 && t < 0.82) {
        const fu = clamp01((t - 0.06) / 0.76);
        const fa = Math.sin(fu * Math.PI);
        const floatY = Math.round(cy - 34 - fu * 78);
        const tag = isAwaken ? 'AWAKEN!!' : isUnlock ? 'UNLOCKED!!' : fx.isMaxLevel ? 'MAX LEVEL!!' : 'POWER UP!!';
        cmds.push({
            id: 'upfx-pop',
            kind: 'text',
            x: bannerCx,
            y: floatY,
            text: tag,
            size: isAwaken ? 34 : 28,
            bold: true,
            fill: isAwaken ? UI_THEME.awakenBright : UI_THEME.brightGold,
            outline: UI_THEME.inkBlack,
            outlineWidth: 4,
            alpha: fa,
        });
    }
}
