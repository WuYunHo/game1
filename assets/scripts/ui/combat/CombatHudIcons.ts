/**
 * Soul Knight-style pixel glyphs for combat utility buttons.
 * Drawn as chunky rect cells (1px outline language), not system text.
 */
export type CombatHudIconKind = 'control' | 'pause' | 'resume' | 'buttons' | 'gesture';

/** 12×12 maps. `#` = filled pixel. Origin top-left of glyph. */
export const COMBAT_HUD_ICONS: Record<CombatHudIconKind, readonly string[]> = Object.freeze({
    /**
     * Mode switch — left/right chevrons over a toggle track.
     * Reads as "swap control", not a plus / D-pad.
     */
    control: Object.freeze([
        '............',
        '..##....##..',
        '.###....###.',
        '####....####',
        '.###....###.',
        '..##....##..',
        '............',
        '..########..',
        '..#......#..',
        '..#..##..#..',
        '..#......#..',
        '..########..',
    ]),
    /** Pause — twin solid bars. */
    pause: Object.freeze([
        '............',
        '..###..###..',
        '..###..###..',
        '..###..###..',
        '..###..###..',
        '..###..###..',
        '..###..###..',
        '..###..###..',
        '..###..###..',
        '..###..###..',
        '..###..###..',
        '............',
    ]),
    /** Resume — play triangle pointing right (centered). */
    resume: Object.freeze([
        '............',
        '...#........',
        '...##.......',
        '...###......',
        '...####.....',
        '...#####....',
        '...######...',
        '...#####....',
        '...####.....',
        '...###......',
        '...##.......',
        '...#........',
    ]),
    /** Popup: lane buttons mode — twin pads with arrow notches. */
    buttons: Object.freeze([
        '............',
        '.###....###.',
        '#...#..#...#',
        '#.#.#..#.#.#',
        '#...#..#...#',
        '.###....###.',
        '............',
        '..#......#..',
        '.###....###.',
        '..#......#..',
        '............',
        '............',
    ]),
    /** Popup: gesture mode — finger + swipe trail. */
    gesture: Object.freeze([
        '............',
        '......##....',
        '.....#..#...',
        '.....#..#...',
        '....######..',
        '....#....#..',
        '....#....#..',
        '..###....#..',
        '.##.#....#..',
        '#...######..',
        '.###........',
        '............',
    ]),
});

export type CombatHudIconPixel = {
    /** Cell column 0..11 */
    col: number;
    /** Cell row 0..11 */
    row: number;
    /** true = cream body, false = outline shell */
    body: boolean;
};

/** Expand `#` cells into outline shell + body for Soul Knight bevel. */
export function combatHudIconPixels(kind: CombatHudIconKind): CombatHudIconPixel[] {
    const map = COMBAT_HUD_ICONS[kind];
    const rows = map.length;
    const cols = map[0].length;
    const solid = new Set<string>();
    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            if (map[r][c] === '#') solid.add(`${c},${r}`);
        }
    }
    const outline = new Set<string>();
    for (const key of solid) {
        const [cs, rs] = key.split(',');
        const c = Number(cs);
        const r = Number(rs);
        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                const nc = c + dc;
                const nr = r + dr;
                if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
                const nk = `${nc},${nr}`;
                if (!solid.has(nk)) outline.add(nk);
            }
        }
    }
    const out: CombatHudIconPixel[] = [];
    for (const key of outline) {
        const [cs, rs] = key.split(',');
        out.push({ col: Number(cs), row: Number(rs), body: false });
    }
    for (const key of solid) {
        const [cs, rs] = key.split(',');
        out.push({ col: Number(cs), row: Number(rs), body: true });
    }
    return out;
}

export const COMBAT_HUD_ICON_GRID = 12;
/** Screen px per glyph cell — keeps icons chunky on 56px plaques. */
export const COMBAT_HUD_ICON_CELL = 3;
