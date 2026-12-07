/**
 * Soul Knight-style 12×12 pixel glyphs for out-of-match UI screens.
 * Mirrors CombatHudIcons.ts: chunky rect cells with 1px black outline shells.
 * Pure TypeScript (no Cocos imports) so Canvas preview and Node tests share it.
 */
export type OutOfMatchIconKind =
    | 'rice'
    | 'visa'
    | 'trophy'
    | 'gear'
    | 'station'
    | 'hero'
    | 'talent'
    | 'armory'
    | 'map'
    | 'medal'
    | 'squad_start'
    | 'squad_cap'
    | 'firepower'
    | 'fire_rate'
    | 'fire_range'
    | 'rice_yield'
    | 'gun0'
    | 'gun1'
    | 'gun2'
    | 'lock'
    | 'skull'
    | 'blessing'
    | 'dice'
    | 'book'
    | 'check'
    | 'play'
    | 'debug';

export const OUT_ICON_GRID = 12;

export type OutOfMatchIconPixel = {
    /** Cell column 0..11 */
    col: number;
    /** Cell row 0..11 */
    row: number;
    /** true = colored glyph body, false = black outline shell */
    body: boolean;
};

/** 12×12 maps. `#` = filled pixel. Strictly 12 rows × 12 chars each. */
export const OUT_MATCH_ICONS: Record<OutOfMatchIconKind, readonly string[]> = Object.freeze({
    /** Steaming rice bowl. */
    rice: Object.freeze([
        '....#..#....',
        '...#..#.....',
        '....####....',
        '..########..',
        '.##########.',
        '.##########.',
        '.#........#.',
        '.##########.',
        '..########..',
        '...######...',
        '...######...',
        '............',
    ]),
    /** Hexagonal energy core / VISA chip. */
    visa: Object.freeze([
        '.....##.....',
        '...######...',
        '..########..',
        '.###.##.###.',
        '.##..##..##.',
        '.##.####.##.',
        '.##.####.##.',
        '.##..##..##.',
        '.###.##.###.',
        '..########..',
        '...######...',
        '.....##.....',
    ]),
    /** Leaderboard trophy cup. */
    trophy: Object.freeze([
        '..########..',
        '.##########.',
        '#.#.####.#.#',
        '#..######..#',
        '.#.######.#.',
        '...######...',
        '....####....',
        '.....##.....',
        '.....##.....',
        '...######...',
        '..########..',
        '............',
    ]),
    /** Settings gear cog. */
    gear: Object.freeze([
        '....####....',
        '.#..####..#.',
        '.##########.',
        '..###..###..',
        '####....####',
        '####....####',
        '..###..###..',
        '.##########.',
        '.#..####..#.',
        '....####....',
        '............',
        '............',
    ]),
    /** Subway station / locomotive front. */
    station: Object.freeze([
        '...######...',
        '..########..',
        '.##########.',
        '.##..##..##.',
        '.##..##..##.',
        '.##########.',
        '.##########.',
        '.##.####.##.',
        '.##########.',
        '..#......#..',
        '.#........#.',
        '............',
    ]),
    /** Hero / AI character portrait emblem. */
    hero: Object.freeze([
        '....####....',
        '...######...',
        '..########..',
        '..##.##.##..',
        '..########..',
        '...######...',
        '....####....',
        '..########..',
        '.##########.',
        '.##########.',
        '.###....###.',
        '............',
    ]),
    /** Spark / talent crystal. */
    talent: Object.freeze([
        '.....##.....',
        '.....##.....',
        '....####....',
        '...######...',
        '.##########.',
        '############',
        '.##########.',
        '...######...',
        '....####....',
        '.....##.....',
        '.....##.....',
        '............',
    ]),
    /** Crossed weapon / armory emblem. */
    armory: Object.freeze([
        '.........##.',
        '........###.',
        '..##...###..',
        '.###..###...',
        '..######....',
        '...####.....',
        '...####.....',
        '..######....',
        '.###..###...',
        '.##....###..',
        '........###.',
        '.........##.',
    ]),
    /** Route map / station pin. */
    map: Object.freeze([
        '....####....',
        '..########..',
        '.###....###.',
        '.##..##..##.',
        '.##..##..##.',
        '.###....###.',
        '..########..',
        '...######...',
        '....####....',
        '.....##.....',
        '..########..',
        '............',
    ]),
    /** Achievement ribbon medal. */
    medal: Object.freeze([
        '..###..###..',
        '..###..###..',
        '...######...',
        '....####....',
        '..########..',
        '.###.##.###.',
        '.##.####.##.',
        '.###.##.###.',
        '..########..',
        '...######...',
        '....####....',
        '............',
    ]),
    /** Squad reinforcement fish + plus. */
    squad_start: Object.freeze([
        '........##..',
        '......######',
        '........##..',
        '...#####....',
        '.########...',
        '##########.#',
        '##########.#',
        '.########...',
        '...#####....',
        '....##..##..',
        '............',
        '............',
    ]),
    /** Triple-fish formation cap. */
    squad_cap: Object.freeze([
        '....####....',
        '...######...',
        '....####....',
        '.###....###.',
        '#####..#####',
        '.###....###.',
        '....####....',
        '..########..',
        '.##########.',
        '............',
        '............',
        '............',
    ]),
    /** Firepower burst bolt. */
    firepower: Object.freeze([
        '......###...',
        '.....###....',
        '....###.....',
        '...######...',
        '..########..',
        '.########...',
        '.....###....',
        '....###.....',
        '...###......',
        '..###.......',
        '..##........',
        '............',
    ]),
    /** Rapid reload twin arrows. */
    fire_rate: Object.freeze([
        '..##....##..',
        '..###...###.',
        '..####..####',
        '..#####.####',
        '..####..####',
        '..###...###.',
        '..##....##..',
        '............',
        '.##########.',
        '.##########.',
        '............',
        '............',
    ]),
    /** Sonar radar rings. */
    fire_range: Object.freeze([
        '....####....',
        '..##....##..',
        '.#...##...#.',
        '.#..#..#..#.',
        '#..#.##.#..#',
        '#..#.##.#..#',
        '.#..#..#..#.',
        '.#...##...#.',
        '..##....##..',
        '....####....',
        '............',
        '............',
    ]),
    /** Double rice harvest grain. */
    rice_yield: Object.freeze([
        '..##....##..',
        '.####..####.',
        '..##....##..',
        '...##..##...',
        '..########..',
        '.##########.',
        '.#........#.',
        '.##########.',
        '..########..',
        '...######...',
        '............',
        '............',
    ]),
    /** Tier 0: compact single-barrel water blaster. */
    gun0: Object.freeze([
        '............',
        '............',
        '..#######...',
        '.#########..',
        '.##########.',
        '.#########..',
        '.####.......',
        '.###........',
        '.###........',
        '..#.........',
        '............',
        '............',
    ]),
    /** Tier 1: twin-barrel shotgun. */
    gun1: Object.freeze([
        '............',
        '..########..',
        '.##########.',
        '..########..',
        '.##########.',
        '.#########..',
        '.####.#.....',
        '.###........',
        '.###........',
        '..#.........',
        '............',
        '............',
    ]),
    /** Tier 2: heavy tri-beam assault cannon. */
    gun2: Object.freeze([
        '...##.......',
        '..#########.',
        '.###########',
        '.###########',
        '.###########',
        '.######.##..',
        '.#####......',
        '.####.......',
        '.###........',
        '..##........',
        '............',
        '............',
    ]),
    /** Padlock for locked items. */
    lock: Object.freeze([
        '....####....',
        '...#....#...',
        '...#....#...',
        '..########..',
        '.##########.',
        '.####..####.',
        '.####..####.',
        '.#####.####.',
        '.##########.',
        '..########..',
        '............',
        '............',
    ]),
    /** Danger skull for heat affixes. */
    skull: Object.freeze([
        '...######...',
        '..########..',
        '.##########.',
        '.##..##..##.',
        '.##..##..##.',
        '.##########.',
        '..########..',
        '...######...',
        '...#.##.#...',
        '...#.##.#...',
        '............',
        '............',
    ]),
    /** Twin-wing blessing crest. */
    blessing: Object.freeze([
        '#..........#',
        '##...##...##',
        '###.####.###',
        '.##########.',
        '..########..',
        '...######...',
        '..########..',
        '.###.##.###.',
        '....####....',
        '.....##.....',
        '............',
        '............',
    ]),
    /** Reroll / random seed die. */
    dice: Object.freeze([
        '.##########.',
        '#..........#',
        '#..##..##..#',
        '#..##..##..#',
        '#..........#',
        '#....##....#',
        '#....##....#',
        '#..........#',
        '#..##..##..#',
        '#..##..##..#',
        '#..........#',
        '.##########.',
    ]),
    /** Field guide book. */
    book: Object.freeze([
        '..########..',
        '.##########.',
        '.##.####.##.',
        '.##.####.##.',
        '.##.####.##.',
        '.##.####.##.',
        '.##.####.##.',
        '.##########.',
        '.#........#.',
        '.##########.',
        '..########..',
        '............',
    ]),
    /** Bold checkmark. */
    check: Object.freeze([
        '............',
        '.........##.',
        '........###.',
        '.......###..',
        '.#....###...',
        '###..###....',
        '.######.....',
        '..####......',
        '...##.......',
        '............',
        '............',
        '............',
    ]),
    /** Forward battle play triangle. */
    play: Object.freeze([
        '..#.........',
        '..##........',
        '..###.......',
        '..####......',
        '..#####.....',
        '..######....',
        '..######....',
        '..#####.....',
        '..####......',
        '..###.......',
        '..##........',
        '..#.........',
    ]),
    /** Developer debug terminal console (`>_`). */
    debug: Object.freeze([
        '............',
        '.##########.',
        '#..........#',
        '#.##.......#',
        '#..##......#',
        '#...##.....#',
        '#..##......#',
        '#.##..####.#',
        '#..........#',
        '.##########.',
        '...######...',
        '............',
    ]),
});

const iconPixelCache = new Map<OutOfMatchIconKind, readonly OutOfMatchIconPixel[]>();

/** Expand `#` cells into 8-neighbor black outline shell + colored body. */
export function outOfMatchIconPixels(kind: OutOfMatchIconKind): readonly OutOfMatchIconPixel[] {
    const cached = iconPixelCache.get(kind);
    if (cached) return cached;

    const map = OUT_MATCH_ICONS[kind];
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
    const out: OutOfMatchIconPixel[] = [];
    for (const key of outline) {
        const [cs, rs] = key.split(',');
        out.push({ col: Number(cs), row: Number(rs), body: false });
    }
    for (const key of solid) {
        const [cs, rs] = key.split(',');
        out.push({ col: Number(cs), row: Number(rs), body: true });
    }
    const frozen = Object.freeze(out);
    iconPixelCache.set(kind, frozen);
    return frozen;
}
