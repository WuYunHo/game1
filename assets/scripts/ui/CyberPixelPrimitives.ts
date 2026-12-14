import type { DrawCommand } from './combat/ZombieGatePresentation';
import { UI_THEME } from './UiTheme';

/**
 * Shared Pixel-Art UI geometry builders ("My Heroes · Twilight Dungeon Pixel").
 * Keeps integer pixel alignment, deep plum-black outlines (#0b0814), soft radial glow
 * sprites instead of square glow patches, and single-batch dynamic pixel arrows/reticles.
 */
export const PX_OUTLINE = UI_THEME.inkBlack;
export const PX_SHADOW = UI_THEME.shadow;

export type PixelChamferStyle = {
    x: number;
    y: number;
    w: number;
    h: number;
    fill: string;
    rimTL: string;
    rimBR: string;
    hiColor?: string;
    bezelColor?: string;
    lipColor?: string;
    /** Pixel unit size (3 or 4). */
    pixel?: number;
    /** Number of staircase steps at TL & BR corners (2..4). */
    steps?: number;
    /** Tactile 3D pixel bottom lip height (0 for flat). */
    lipHeight?: number;
    /** Adds crisp outer shadow offset below lip. */
    shadow?: boolean;
    /** Adds subtle pixel-dither top gloss + corner rivet pixels. */
    rivets?: boolean;
    rivetColor?: string;
    /** Bottom-left cyber LED color (omit to hide). */
    ledColor?: string;
    /** Adds 3-segment pixel telemetry bar along bottom edge (for wide CTAs/buttons). */
    telemetryColors?: readonly [string, string, string];
    /** Subtle top laser pixel accent color. */
    laserColor?: string;
    /** Adds subtle horizontal pixel-dither scan stripe inside plate. */
    scanTint?: string;
};

/**
 * Emits horizontal pixel-stepped slices forming an asymmetric chamfered plate
 * (TL & BR staircase corners, `steps` stairs of size `p`).
 */
export function appendSteppedChamferFill(
    target: DrawCommand[],
    idPrefix: string,
    cx: number,
    cy: number,
    w: number,
    h: number,
    p: number,
    steps: number,
    fill: string,
) {
    const rw = Math.max(p * 2, Math.round(w));
    const rh = Math.max(p * 2, Math.round(h));
    const x0 = Math.round(cx - rw * 0.5);
    const y0 = Math.round(cy - rh * 0.5);
    const s = Math.max(0, Math.min(steps, Math.floor((Math.min(rw, rh) - p * 2) / (2 * p))));
    let idx = 0;

    for (let k = 0; k < s; k++) {
        const trimL = (s - k) * p;
        const sw = Math.max(p, rw - trimL);
        target.push({
            id: `${idPrefix}-t${idx++}`,
            kind: 'rect',
            x: x0 + trimL + sw * 0.5,
            y: y0 + k * p + p * 0.5,
            w: sw,
            h: p,
            fill,
            radius: 0,
        });
    }

    const midH = rh - s * p * 2;
    if (midH > 0) {
        target.push({
            id: `${idPrefix}-m`,
            kind: 'rect',
            x: x0 + rw * 0.5,
            y: y0 + s * p + midH * 0.5,
            w: rw,
            h: midH,
            fill,
            radius: 0,
        });
    }

    for (let k = 0; k < s; k++) {
        const trimR = (k + 1) * p;
        const sw = Math.max(p, rw - trimR);
        target.push({
            id: `${idPrefix}-b${idx++}`,
            kind: 'rect',
            x: x0 + sw * 0.5,
            y: y0 + rh - (s - k) * p + p * 0.5,
            w: sw,
            h: p,
            fill,
            radius: 0,
        });
    }
}

/**
 * Emits horizontal pixel-stepped slices forming a symmetrical 4-corner pixel octagon/chamfer.
 */
export function appendSteppedOctagonFill(
    target: DrawCommand[],
    idPrefix: string,
    cx: number,
    cy: number,
    w: number,
    h: number,
    p: number,
    steps: number,
    fill: string,
) {
    const rw = Math.max(p * 2, Math.round(w));
    const rh = Math.max(p * 2, Math.round(h));
    const x0 = Math.round(cx - rw * 0.5);
    const y0 = Math.round(cy - rh * 0.5);
    const s = Math.max(0, Math.min(steps, Math.floor((Math.min(rw, rh) - p * 2) / (2 * p))));
    let idx = 0;

    for (let k = 0; k < s; k++) {
        const trim = (s - k) * p;
        const sw = Math.max(p, rw - trim * 2);
        target.push({
            id: `${idPrefix}-t${idx++}`,
            kind: 'rect',
            x: x0 + rw * 0.5,
            y: y0 + k * p + p * 0.5,
            w: sw,
            h: p,
            fill,
            radius: 0,
        });
    }

    const midH = rh - s * p * 2;
    if (midH > 0) {
        target.push({
            id: `${idPrefix}-m`,
            kind: 'rect',
            x: x0 + rw * 0.5,
            y: y0 + s * p + midH * 0.5,
            w: rw,
            h: midH,
            fill,
            radius: 0,
        });
    }

    for (let k = 0; k < s; k++) {
        const trim = (k + 1) * p;
        const sw = Math.max(p, rw - trim * 2);
        target.push({
            id: `${idPrefix}-b${idx++}`,
            kind: 'rect',
            x: x0 + rw * 0.5,
            y: y0 + rh - (s - k) * p + p * 0.5,
            w: sw,
            h: p,
            fill,
            radius: 0,
        });
    }
}

/**
 * Emits a complete Cyberpunk Pixel-Art asymmetric chamfered armor plate / button
 * in ONE batched DrawCommand (`graphicsBatch`):
 *  - Hard black pixel silhouette outline (#05070c)
 *  - Optional 3D arcade pixel bottom lip
 *  - Dual-tone stepped neon pixel rim (TL primary <-> BR counter-accent)
 *  - Deep carbon core body + pixel top bevel highlight + optional rivets / LEDs / telemetry strip
 */
export function pushCyberPixelPlate(
    cmds: DrawCommand[],
    id: string,
    style: PixelChamferStyle,
) {
    const p = Math.max(2, Math.round(style.pixel ?? 4));
    const rx = Math.round(style.x);
    const ry = Math.round(style.y);
    const rw = Math.max(p * 6, Math.round(style.w));
    const rh = Math.max(p * 5, Math.round(style.h));
    const lipH = Math.max(0, Math.round(style.lipHeight ?? 0));
    const maxSteps = Math.max(1, Math.floor((Math.min(rw, rh) - p * 4) / (2 * p)));
    const steps = Math.max(1, Math.min(style.steps ?? (Math.min(rw, rh) >= 64 ? 3 : 2), maxSteps));
    const cut = steps * p;

    const x0 = Math.round(rx - rw * 0.5);
    const x1 = x0 + rw;
    const y0 = Math.round(ry - rh * 0.5);
    const y1 = y0 + rh;

    const sub: DrawCommand[] = [];

    // 1. Optional hard pixel drop shadow below lip
    if (style.shadow) {
        appendSteppedChamferFill(
            sub,
            `${id}-sh`,
            rx,
            ry + lipH + p,
            rw + p * 2,
            rh + p * 2,
            p,
            steps,
            PX_SHADOW,
        );
    }

    // 2. Hard black pixel outline around plate + 3D bottom lip
    if (lipH > 0) {
        appendSteppedChamferFill(
            sub,
            `${id}-ol-lip`,
            rx,
            ry + lipH,
            rw + p * 2,
            rh + p * 2,
            p,
            steps,
            PX_OUTLINE,
        );
    }
    appendSteppedChamferFill(
        sub,
        `${id}-ol`,
        rx,
        ry,
        rw + p * 2,
        rh + p * 2,
        p,
        steps,
        PX_OUTLINE,
    );

    // 3. 3D pixel tactile bottom lip (visible below bottom rim)
    if (lipH > 0 && style.lipColor) {
        appendSteppedChamferFill(
            sub,
            `${id}-lip`,
            rx,
            ry + lipH,
            rw,
            rh,
            p,
            steps,
            style.lipColor,
        );
    }

    // 4. Outer rim shell: base BR counter-accent fill, then TL primary neon edge + staircase over top-left
    appendSteppedChamferFill(sub, `${id}-rim-br`, rx, ry, rw, rh, p, steps, style.rimBR);

    // Top-left primary neon rim (top bar + left bar + crisp staircase blocks)
    sub.push({
        id: `${id}-rim-t`,
        kind: 'rect',
        x: x0 + cut + (rw - cut) * 0.5,
        y: y0 + p * 0.5,
        w: Math.max(p, rw - cut),
        h: p,
        fill: style.rimTL,
        radius: 0,
    });
    sub.push({
        id: `${id}-rim-l`,
        kind: 'rect',
        x: x0 + p * 0.5,
        y: y0 + cut + (rh - cut) * 0.5,
        w: p,
        h: Math.max(p, rh - cut),
        fill: style.rimTL,
        radius: 0,
    });
    for (let k = 0; k < steps; k++) {
        sub.push({
            id: `${id}-rim-tl${k}`,
            kind: 'rect',
            x: x0 + (steps - k) * p + p * 0.5,
            y: y0 + k * p + p * 0.5,
            w: p,
            h: p,
            fill: style.rimTL,
            radius: 0,
        });
        sub.push({
            id: `${id}-rim-tlb${k}`,
            kind: 'rect',
            x: x0 + (steps - 1 - k) * p + p * 0.5,
            y: y0 + (k + 1) * p + p * 0.5,
            w: p,
            h: p,
            fill: style.rimTL,
            radius: 0,
        });
    }

    // 5. Optional inner dark pixel bezel between neon rim and core (makes neon pop!)
    const innerSteps = Math.max(1, steps - 1);
    if (style.bezelColor && rw >= p * 10 && rh >= p * 8) {
        appendSteppedChamferFill(sub, `${id}-bz`, rx, ry, rw - p * 2, rh - p * 2, p, innerSteps, style.bezelColor);
        appendSteppedChamferFill(sub, `${id}-in`, rx, ry, rw - p * 3, rh - p * 3, p, Math.max(1, innerSteps - 1), style.fill);
    } else {
        appendSteppedChamferFill(sub, `${id}-in`, rx, ry, rw - p * 2, rh - p * 2, p, innerSteps, style.fill);
    }

    // 6. Optional subtle interior horizontal cyber-scan band
    if (style.scanTint && rh >= p * 12) {
        sub.push({
            id: `${id}-sc0`,
            kind: 'rect',
            x: rx,
            y: y0 + Math.round(rh * 0.32),
            w: Math.max(p * 4, rw - cut * 2),
            h: p,
            fill: style.scanTint,
            radius: 0,
        });
    }

    // 7. Crisp top inner pixel specular bevel (authentic 16-bit/32-bit pixel button craft)
    const hiCol = style.laserColor ?? style.hiColor;
    if (hiCol && rh >= p * 7) {
        const hiLeft = x0 + cut + p;
        const hiRight = x1 - p * 2;
        if (hiRight > hiLeft + p * 2) {
            sub.push({
                id: `${id}-hi`,
                kind: 'rect',
                x: (hiLeft + hiRight) * 0.5,
                y: y0 + p * 1.5,
                w: hiRight - hiLeft,
                h: Math.max(2, p - 1),
                fill: hiCol,
                radius: 0,
            });
        }
    }

    // 8. Corner pixel rivets / cyber bolts
    if (style.rivets && rw >= p * 14 && rh >= p * 10) {
        const rc = style.rivetColor ?? style.rimTL;
        sub.push(
            { id: `${id}-rv-tr`, kind: 'rect', x: x1 - p * 2.5, y: y0 + p * 2.5, w: p, h: p, fill: rc, radius: 0 },
            { id: `${id}-rv-bl`, kind: 'rect', x: x0 + p * 2.5, y: y1 - p * 2.5, w: p, h: p, fill: style.rimBR, radius: 0 },
        );
    }

    // 9. Bottom-left cyber signal LED pixel
    if (style.ledColor && rw >= p * 12 && rh >= p * 8) {
        sub.push({
            id: `${id}-led`,
            kind: 'rect',
            x: x0 + p * 2.5,
            y: y1 - p * 2.5,
            w: p + 1,
            h: p + 1,
            fill: style.ledColor,
            radius: 0,
        });
    }

    // 10. 3-block pixel telemetry bar on wide buttons/modals
    if (style.telemetryColors && rw >= 220 && rh >= 52) {
        const [c0, c1, c2] = style.telemetryColors;
        const barY = y1 - p * 2.2;
        sub.push(
            { id: `${id}-tb0`, kind: 'rect', x: rx - 44, y: barY, w: p * 4, h: p, fill: c0, radius: 0 },
            { id: `${id}-tb1`, kind: 'rect', x: rx + 2, y: barY, w: p * 15, h: p, fill: c1, radius: 0 },
            { id: `${id}-tb2`, kind: 'rect', x: rx + 50, y: barY, w: p * 5, h: p, fill: c2, radius: 0 },
        );
    }

    cmds.push({
        id,
        kind: 'graphicsBatch',
        fill: `cpxp:${rx}:${ry}:${rw}:${rh}:${p}:${steps}:${lipH}:${style.fill}:${style.rimTL}:${style.rimBR}:${hiCol ?? ''}:${style.ledColor ?? ''}`,
        graphicsCommands: sub,
    });
}

export type PixelOctagonStyle = {
    x: number;
    y: number;
    w: number;
    h?: number;
    fill: string;
    rim: string;
    rimBR?: string;
    hiColor?: string;
    lipColor?: string;
    pixel?: number;
    steps?: number;
    lipHeight?: number;
    /** Adds pixel-stepped translucent glow halo behind the octagon (separate alpha rect). */
    glowColor?: string;
    glowAlpha?: number;
};

/**
 * Emits a crisp Cyberpunk Pixel-Art octagonal medallion / skill pad / HUD orb
 * (replaces smooth anti-aliased vector ellipses).
 */
export function pushCyberPixelOctagon(
    cmds: DrawCommand[],
    id: string,
    style: PixelOctagonStyle,
) {
    const p = Math.max(2, Math.round(style.pixel ?? 3));
    const rx = Math.round(style.x);
    const ry = Math.round(style.y);
    const rw = Math.max(p * 6, Math.round(style.w));
    const rh = Math.max(p * 6, Math.round(style.h ?? style.w));
    const lipH = Math.max(0, Math.round(style.lipHeight ?? 0));
    const steps = Math.max(1, Math.min(style.steps ?? (Math.min(rw, rh) >= 64 ? 3 : 2), Math.floor((Math.min(rw, rh) - p * 4) / (2 * p))));

    if (style.glowColor && (style.glowAlpha ?? 0) > 0.01) {
        cmds.push({
            id: `${id}-gl`,
            kind: 'image',
            asset: 'ui-glow-radial',
            x: rx,
            y: ry,
            w: rw + p * 10,
            h: rh + p * 10,
            tint: style.glowColor,
            alpha: Math.min(0.65, (style.glowAlpha ?? 0.2) * 1.8),
        });
    }

    const sub: DrawCommand[] = [];
    if (lipH > 0) {
        appendSteppedOctagonFill(sub, `${id}-oll`, rx, ry + lipH, rw + p * 2, rh + p * 2, p, steps, PX_OUTLINE);
    }
    appendSteppedOctagonFill(sub, `${id}-ol`, rx, ry, rw + p * 2, rh + p * 2, p, steps, PX_OUTLINE);
    if (lipH > 0 && style.lipColor) {
        appendSteppedOctagonFill(sub, `${id}-lip`, rx, ry + lipH, rw, rh, p, steps, style.lipColor);
    }
    appendSteppedOctagonFill(sub, `${id}-rim`, rx, ry, rw, rh, p, steps, style.rim);
    if (style.rimBR && style.rimBR !== style.rim) {
        const y1 = Math.round(ry + rh * 0.5);
        const cut = steps * p;
        sub.push({
            id: `${id}-rimb`,
            kind: 'rect',
            x: rx,
            y: y1 - p * 0.5,
            w: Math.max(p * 2, rw - cut * 2),
            h: p,
            fill: style.rimBR,
            radius: 0,
        });
    }
    appendSteppedOctagonFill(sub, `${id}-in`, rx, ry, rw - p * 2, rh - p * 2, p, Math.max(1, steps - 1), style.fill);

    if (style.hiColor && rh >= p * 8) {
        const y0 = Math.round(ry - rh * 0.5);
        const cut = steps * p;
        const hiW = Math.max(p * 2, rw - cut * 2 - p * 2);
        sub.push({
            id: `${id}-hi`,
            kind: 'rect',
            x: rx,
            y: y0 + p * 1.5,
            w: hiW,
            h: Math.max(2, p - 1),
            fill: style.hiColor,
            radius: 0,
        });
    }

    cmds.push({
        id,
        kind: 'graphicsBatch',
        fill: `cpoct:${rx}:${ry}:${rw}:${rh}:${p}:${steps}:${lipH}:${style.fill}:${style.rim}:${style.rimBR ?? ''}:${style.hiColor ?? ''}`,
        graphicsCommands: sub,
    });
}

/**
 * Emits a stepped-pixel cyberpunk horizon rail (gold outer wings -> 2-step pixel drop -> cyan center bus).
 * Replaces smooth diagonal vector horizon rails in topBar, bottomNav, and stationHeader.
 */
export function pushPixelSteppedRail(
    cmds: DrawCommand[],
    id: string,
    x0: number,
    x1: number,
    wingW: number,
    wingY: number,
    busY: number,
    wingColor: string,
    busColor: string,
    p = 4,
) {
    const sub: DrawCommand[] = [];
    const wy = Math.round(wingY);
    const by = Math.round(busY);
    const midY = Math.round((wy + by) * 0.5);
    const lx0 = Math.round(x0);
    const rx1 = Math.round(x1);
    const ww = Math.max(p * 4, Math.round(wingW));
    const leftDropX = lx0 + ww;
    const rightDropX = rx1 - ww;

    // Dark pixel shadow track underneath for crisp contrast
    sub.push(
        { id: `${id}-sh-l`, kind: 'rect', x: lx0 + ww * 0.5, y: wy + p, w: ww, h: p, fill: PX_OUTLINE, radius: 0 },
        { id: `${id}-sh-c`, kind: 'rect', x: (leftDropX + rightDropX) * 0.5, y: by + p, w: Math.max(p * 4, rightDropX - leftDropX - p * 2), h: p, fill: PX_OUTLINE, radius: 0 },
        { id: `${id}-sh-r`, kind: 'rect', x: rx1 - ww * 0.5, y: wy + p, w: ww, h: p, fill: PX_OUTLINE, radius: 0 },
    );

    // Outer gold wing rails
    sub.push(
        { id: `${id}-wl`, kind: 'rect', x: lx0 + ww * 0.5, y: wy, w: ww, h: p, fill: wingColor, radius: 0 },
        { id: `${id}-wr`, kind: 'rect', x: rx1 - ww * 0.5, y: wy, w: ww, h: p, fill: wingColor, radius: 0 },
    );

    // Pixel staircase transition + center cyan bus
    sub.push(
        { id: `${id}-sl0`, kind: 'rect', x: leftDropX + p * 0.5, y: midY, w: p, h: p, fill: busColor, radius: 0 },
        { id: `${id}-sr0`, kind: 'rect', x: rightDropX - p * 0.5, y: midY, w: p, h: p, fill: busColor, radius: 0 },
        { id: `${id}-bus`, kind: 'rect', x: (leftDropX + rightDropX) * 0.5, y: by, w: Math.max(p * 4, rightDropX - leftDropX - p * 2), h: p, fill: busColor, radius: 0 },
    );

    cmds.push({
        id,
        kind: 'graphicsBatch',
        fill: `prail:${lx0}:${rx1}:${ww}:${wy}:${by}:${wingColor}:${busColor}:${p}`,
        graphicsCommands: sub,
    });
}

/**
 * Emits a crisp pixel-art chevron (`>` or `<`) made of `p×p` pixel blocks.
 */
export function appendPixelChevron(
    target: DrawCommand[],
    idPrefix: string,
    tipX: number,
    cy: number,
    dir: 1 | -1,
    steps: number,
    p: number,
    fill: string,
) {
    const tx = Math.round(tipX);
    const ty = Math.round(cy);
    target.push({ id: `${idPrefix}-0`, kind: 'rect', x: tx, y: ty, w: p, h: p, fill, radius: 0 });
    for (let k = 1; k <= steps; k++) {
        const bx = tx - dir * k * p;
        target.push(
            { id: `${idPrefix}-u${k}`, kind: 'rect', x: bx, y: ty - k * p, w: p, h: p, fill, radius: 0 },
            { id: `${idPrefix}-d${k}`, kind: 'rect', x: bx, y: ty + k * p, w: p, h: p, fill, radius: 0 },
        );
    }
}

export type PixelArrowDir = 'left' | 'right' | 'up' | 'down';

/**
 * Emits a crisp 4-way pixel-art chevron (`>`, `<`, `^`, `v`) with optional thickness and black outline
 * into an existing subcommand array for single-draw-call batching.
 */
export function appendDirectionalPixelChevron(
    target: DrawCommand[],
    idPrefix: string,
    tipX: number,
    tipY: number,
    dir: PixelArrowDir,
    steps: number,
    p: number,
    fill: string,
    thickness = 2,
    outlineColor?: string,
) {
    const tx = Math.round(tipX);
    const ty = Math.round(tipY);
    const horiz = dir === 'left' || dir === 'right';
    const sign = dir === 'right' || dir === 'down' ? 1 : -1;
    const thick = Math.max(1, Math.round(thickness));

    const emitBody = (col: string, pad: number, suffix: string) => {
        const block = p + pad * 2;
        for (let t = 0; t < thick; t++) {
            const shift = -sign * t * p;
            if (horiz) {
                target.push({ id: `${idPrefix}-${suffix}-c${t}`, kind: 'rect', x: tx + shift, y: ty, w: block, h: block, fill: col, radius: 0 });
            } else {
                target.push({ id: `${idPrefix}-${suffix}-c${t}`, kind: 'rect', x: tx, y: ty + shift, w: block, h: block, fill: col, radius: 0 });
            }
            for (let k = 1; k <= steps; k++) {
                const back = -sign * (k + t) * p;
                const spread = k * p;
                if (horiz) {
                    target.push(
                        { id: `${idPrefix}-${suffix}-u${t}-${k}`, kind: 'rect', x: tx + back, y: ty - spread, w: block, h: block, fill: col, radius: 0 },
                        { id: `${idPrefix}-${suffix}-d${t}-${k}`, kind: 'rect', x: tx + back, y: ty + spread, w: block, h: block, fill: col, radius: 0 },
                    );
                } else {
                    target.push(
                        { id: `${idPrefix}-${suffix}-l${t}-${k}`, kind: 'rect', x: tx - spread, y: ty + back, w: block, h: block, fill: col, radius: 0 },
                        { id: `${idPrefix}-${suffix}-r${t}-${k}`, kind: 'rect', x: tx + spread, y: ty + back, w: block, h: block, fill: col, radius: 0 },
                    );
                }
            }
        }
    };

    if (outlineColor) {
        emitBody(outlineColor, Math.max(2, Math.round(p * 0.65)), 'ol');
    }
    emitBody(fill, 0, 'bd');
}

export type DynamicPixelArrowOptions = {
    /** Arrow tip coordinates in compose space. */
    tipX: number;
    tipY: number;
    dir: PixelArrowDir;
    /** Pixel cell size (default 4). */
    pixel?: number;
    /** Main arrow fill color. */
    fill: string;
    /** Inner specular highlight color (default '#ffffff'). */
    hiColor?: string;
    /** Tail / edge accent color (default '#5ce6f0'). */
    accentColor?: string;
    /** Arrowhead half-span in pixel units (default 4). */
    headRadius?: number;
    /** Shaft length in pixel units (default 5). */
    shaftLen?: number;
    /** Shaft half-width in pixel units (default 1.5 -> 3 cells wide). */
    shaftWidth?: number;
};

/**
 * Emits a handcrafted, arcade-grade pixel-art pointer arrow (drop shadow + hard black outline
 * + tapered barbed head + glossy specular spine + tail accent) in ONE `graphicsBatch`.
 */
export function pushDynamicPixelArrow(
    cmds: DrawCommand[],
    id: string,
    opts: DynamicPixelArrowOptions,
) {
    const p = Math.max(2, Math.round(opts.pixel ?? 4));
    const tx = Math.round(opts.tipX);
    const ty = Math.round(opts.tipY);
    const headR = Math.max(3, Math.round(opts.headRadius ?? 4));
    const shaftLen = Math.max(3, Math.round(opts.shaftLen ?? 5));
    const shaftHalf = Math.max(1, Math.round(opts.shaftWidth ?? 1));
    const horiz = opts.dir === 'left' || opts.dir === 'right';
    const sign = opts.dir === 'right' || opts.dir === 'down' ? 1 : -1;
    const hiCol = opts.hiColor ?? '#ffffff';
    const accCol = opts.accentColor ?? opts.fill;

    const sub: DrawCommand[] = [];

    const pushArrowShape = (ox: number, oy: number, pad: number, col: string, tag: string) => {
        // Tapered arrowhead slices from tip (i=0) back to widest barb (i=headR)
        for (let i = 0; i <= headR; i++) {
            const along = -sign * i * p;
            const span = (i * 2 + 1) * p + pad * 2;
            const thick = p + pad * 2;
            if (horiz) {
                sub.push({
                    id: `${id}-${tag}-h${i}`,
                    kind: 'rect',
                    x: tx + ox + along,
                    y: ty + oy,
                    w: thick,
                    h: span,
                    fill: col,
                    radius: 0,
                });
            } else {
                sub.push({
                    id: `${id}-${tag}-h${i}`,
                    kind: 'rect',
                    x: tx + ox,
                    y: ty + oy + along,
                    w: span,
                    h: thick,
                    fill: col,
                    radius: 0,
                });
            }
        }
        // Shaft extending behind head
        const shaftSpan = (shaftHalf * 2 + 1) * p + pad * 2;
        const shaftTotal = shaftLen * p + pad * 2;
        const shaftMid = -sign * (headR + shaftLen * 0.5 + 0.5) * p;
        if (horiz) {
            sub.push({
                id: `${id}-${tag}-s`,
                kind: 'rect',
                x: tx + ox + shaftMid,
                y: ty + oy,
                w: shaftTotal,
                h: shaftSpan,
                fill: col,
                radius: 0,
            });
        } else {
            sub.push({
                id: `${id}-${tag}-s`,
                kind: 'rect',
                x: tx + ox,
                y: ty + oy + shaftMid,
                w: shaftSpan,
                h: shaftTotal,
                fill: col,
                radius: 0,
            });
        }
    };

    // 1. Offset pixel drop shadow
    pushArrowShape(0, p + 2, p, PX_SHADOW, 'sh');
    // 2. Crisp hard black pixel outline
    pushArrowShape(0, 0, p, PX_OUTLINE, 'ol');
    // 3. Vibrant neon arrow body
    pushArrowShape(0, 0, 0, opts.fill, 'bd');

    // 4. Tail accent cap (last row of shaft)
    const tailOffset = -sign * (headR + shaftLen) * p;
    const tailW = (shaftHalf * 2 + 1) * p;
    sub.push(
        horiz
            ? { id: `${id}-tail`, kind: 'rect', x: tx + tailOffset, y: ty, w: p, h: tailW, fill: accCol, radius: 0 }
            : { id: `${id}-tail`, kind: 'rect', x: tx, y: ty + tailOffset, w: tailW, h: p, fill: accCol, radius: 0 },
    );

    // 5. Inner specular highlight spine along arrowhead + shaft
    const hiLen = (headR + shaftLen - 2) * p;
    const hiMid = -sign * (1.5 + (headR + shaftLen - 2) * 0.5) * p;
    sub.push(
        horiz
            ? { id: `${id}-hi`, kind: 'rect', x: tx + hiMid, y: ty - Math.round(p * 0.5), w: hiLen, h: Math.max(2, p - 1), fill: hiCol, radius: 0 }
            : { id: `${id}-hi`, kind: 'rect', x: tx - Math.round(p * 0.5), y: ty + hiMid, w: Math.max(2, p - 1), h: hiLen, fill: hiCol, radius: 0 },
    );

    cmds.push({
        id,
        kind: 'graphicsBatch',
        fill: `dpa:${tx}:${ty}:${opts.dir}:${p}:${headR}:${shaftLen}:${opts.fill}:${accCol}`,
        graphicsCommands: sub,
    });
}

/**
 * Emits a pulsing, racing stream of directional pixel chevrons (`>>>`, `<<<`, `^^^`, `vvv`)
 * with a sweeping highlight wave in ONE `graphicsBatch`.
 */
export function pushFlowingArrowStream(
    cmds: DrawCommand[],
    id: string,
    opts: {
        startX: number;
        startY: number;
        endX: number;
        endY: number;
        dir: PixelArrowDir;
        count?: number;
        steps?: number;
        pixel?: number;
        clock: number;
        baseColor: string;
        litColor: string;
        dimColor: string;
    },
) {
    const count = Math.max(2, Math.round(opts.count ?? 3));
    const steps = Math.max(2, Math.round(opts.steps ?? 3));
    const p = Math.max(2, Math.round(opts.pixel ?? 4));
    const phase = (opts.clock * 3.4) % 1;
    const waveIdx = Math.floor(phase * count);
    const prevIdx = (waveIdx + count - 1) % count;
    const drift = ((opts.clock * 2.4) % 1) * p * 2;
    const horiz = opts.dir === 'left' || opts.dir === 'right';
    const sign = opts.dir === 'right' || opts.dir === 'down' ? 1 : -1;

    const sub: DrawCommand[] = [];
    for (let i = 0; i < count; i++) {
        const u = count === 1 ? 0.5 : i / (count - 1);
        const cx = Math.round(opts.startX + (opts.endX - opts.startX) * u + (horiz ? sign * drift : 0));
        const cy = Math.round(opts.startY + (opts.endY - opts.startY) * u + (horiz ? 0 : sign * drift));
        const col = i === waveIdx ? opts.litColor : i === prevIdx ? opts.baseColor : opts.dimColor;
        const thick = i === waveIdx ? 2 : 1;
        appendDirectionalPixelChevron(sub, `${id}-${i}`, cx, cy, opts.dir, steps, p, col, thick, PX_OUTLINE);
    }

    cmds.push({
        id,
        kind: 'graphicsBatch',
        fill: `fas:${Math.round(opts.startX)}:${Math.round(opts.startY)}:${Math.round(opts.endX)}:${Math.round(opts.endY)}:${opts.dir}:${waveIdx}:${Math.round(drift)}:${opts.baseColor}`,
        graphicsCommands: sub,
    });
}

/**
 * Emits 4 subtle animated pixel corner reticles (`⌜ ⌝ ⌞ ⌟`) around a target rect —
 * sleek and airy instead of a heavy solid flashing rectangle.
 */
export function pushAnimatedCornerReticles(
    cmds: DrawCommand[],
    id: string,
    cx: number,
    cy: number,
    w: number,
    h: number,
    color: string,
    counterColor: string,
    clock: number,
    p = 4,
) {
    const expand = Math.round(Math.sin(clock * 6.5) * 4);
    const rw = Math.round(w) + expand * 2;
    const rh = Math.round(h) + expand * 2;
    const x0 = Math.round(cx - rw * 0.5);
    const x1 = x0 + rw;
    const y0 = Math.round(cy - rh * 0.5);
    const y1 = y0 + rh;
    const arm = Math.max(p * 4, Math.min(28, Math.round(Math.min(rw, rh) * 0.28)));

    const sub: DrawCommand[] = [];
    const addCorner = (tag: string, ax: number, ay: number, dx: number, dy: number, col: string) => {
        // Dark outline backing
        sub.push(
            { id: `${id}-${tag}-oh`, kind: 'rect', x: ax + dx * arm * 0.5, y: ay, w: arm + p, h: p + 4, fill: PX_OUTLINE, radius: 0 },
            { id: `${id}-${tag}-ov`, kind: 'rect', x: ax, y: ay + dy * arm * 0.5, w: p + 4, h: arm + p, fill: PX_OUTLINE, radius: 0 },
        );
        // Neon L-bracket
        sub.push(
            { id: `${id}-${tag}-h`, kind: 'rect', x: ax + dx * arm * 0.5, y: ay, w: arm, h: p, fill: col, radius: 0 },
            { id: `${id}-${tag}-v`, kind: 'rect', x: ax, y: ay + dy * arm * 0.5, w: p, h: arm, fill: col, radius: 0 },
        );
    };

    addCorner('tl', x0, y0, 1, 1, color);
    addCorner('tr', x1, y0, -1, 1, counterColor);
    addCorner('bl', x0, y1, 1, -1, counterColor);
    addCorner('br', x1, y1, -1, -1, color);

    cmds.push({
        id,
        kind: 'graphicsBatch',
        fill: `ret:${Math.round(cx)}:${Math.round(cy)}:${rw}:${rh}:${color}:${counterColor}`,
        graphicsCommands: sub,
    });
}

/**
 * Emits a chunky pixel-bracketed recessed frame overlay (hard black outer edge + pixel L-brackets + left bar).
 * Intended to pair with a translucent `rect` body (`${id}-body`).
 */
export function pushCyberPixelReadoutFrame(
    cmds: DrawCommand[],
    id: string,
    x: number,
    y: number,
    w: number,
    h: number,
    accent: string,
    counterAccent: string,
    opts: {
        pixel?: number;
        tinyPill?: boolean;
        cornerPips?: boolean;
        pipColorTL?: string;
        pipColorBR?: string;
    } = {},
) {
    const p = Math.max(2, Math.round(opts.pixel ?? 3));
    const rx = Math.round(x);
    const ry = Math.round(y);
    const rw = Math.round(w);
    const rh = Math.round(h);
    const x0 = Math.round(rx - rw * 0.5);
    const x1 = x0 + rw;
    const y0 = Math.round(ry - rh * 0.5);
    const y1 = y0 + rh;

    const sub: DrawCommand[] = [];
    // Crisp dark pixel border with 1-pixel clipped corners (notched pixel silhouette)
    sub.push(
        { id: `${id}-ot`, kind: 'rect', x: rx, y: y0 - p * 0.5, w: Math.max(p * 2, rw - p * 2), h: p, fill: PX_OUTLINE, radius: 0 },
        { id: `${id}-ob`, kind: 'rect', x: rx, y: y1 + p * 0.5, w: Math.max(p * 2, rw - p * 2), h: p, fill: PX_OUTLINE, radius: 0 },
        { id: `${id}-ol`, kind: 'rect', x: x0 - p * 0.5, y: ry, w: p, h: Math.max(p * 2, rh - p * 2), fill: PX_OUTLINE, radius: 0 },
        { id: `${id}-or`, kind: 'rect', x: x1 + p * 0.5, y: ry, w: p, h: Math.max(p * 2, rh - p * 2), fill: PX_OUTLINE, radius: 0 },
    );

    if (opts.tinyPill) {
        sub.push(
            { id: `${id}-lb`, kind: 'rect', x: x0 + p * 0.5, y: ry, w: p, h: Math.max(p * 2, rh - p * 2), fill: accent, radius: 0 },
            { id: `${id}-rb`, kind: 'rect', x: x1 - p * 0.5, y: ry, w: p, h: Math.max(p * 2, rh - p * 2), fill: counterAccent, radius: 0 },
        );
    } else {
        const tk = Math.max(p * 3, Math.min(p * 5, Math.round(Math.min(rw, rh) * 0.25 / p) * p));
        // Top-left chunky pixel L-reticle
        sub.push(
            { id: `${id}-tlh`, kind: 'rect', x: x0 + tk * 0.5, y: y0 + p * 0.5, w: tk, h: p, fill: accent, radius: 0 },
            { id: `${id}-tlv`, kind: 'rect', x: x0 + p * 0.5, y: y0 + tk * 0.5, w: p, h: tk, fill: accent, radius: 0 },
        );
        // Bottom-right chunky pixel L-reticle
        sub.push(
            { id: `${id}-brh`, kind: 'rect', x: x1 - tk * 0.5, y: y1 - p * 0.5, w: tk, h: p, fill: counterAccent, radius: 0 },
            { id: `${id}-brv`, kind: 'rect', x: x1 - p * 0.5, y: y1 - tk * 0.5, w: p, h: tk, fill: counterAccent, radius: 0 },
        );
        // Left stepped pixel accent bar
        const barH = Math.max(p * 3, rh - tk * 2);
        if (barH >= p * 2) {
            sub.push({
                id: `${id}-lbar`,
                kind: 'rect',
                x: x0 + p * 0.5,
                y: ry,
                w: p,
                h: barH,
                fill: accent,
                radius: 0,
            });
        }
        if (opts.cornerPips && rw >= 160 && rh >= 44) {
            sub.push(
                { id: `${id}-p0`, kind: 'rect', x: x1 - p * 2.5, y: y0 + p * 2.5, w: p + 1, h: p + 1, fill: opts.pipColorTL ?? UI_THEME.brightGold, radius: 0 },
                { id: `${id}-p1`, kind: 'rect', x: x1 - p * 4.5, y: y0 + p * 2.5, w: p, h: p, fill: accent, radius: 0 },
                { id: `${id}-p2`, kind: 'rect', x: x0 + p * 2.5, y: y1 - p * 2.5, w: p + 1, h: p + 1, fill: opts.pipColorBR ?? UI_THEME.cyan, radius: 0 },
            );
        }
    }

    cmds.push({
        id,
        kind: 'graphicsBatch',
        fill: `cpr:${rx}:${ry}:${rw}:${rh}:${p}:${accent}:${counterAccent}:${opts.tinyPill ? 1 : 0}:${opts.cornerPips ? 1 : 0}`,
        graphicsCommands: sub,
    });
}
