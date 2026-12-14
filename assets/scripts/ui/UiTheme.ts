/**
 * Unified "My Heroes · Twilight Dungeon Pixel" UI theme tokens.
 * Single source of truth shared across combat HUD, out-of-match screens,
 * modals, tutorials, loading screen, and procedural pixel UI textures.
 * Zero engine imports so Node tests, Canvas preview, and Cocos Creator share it identically.
 */
export const UI_THEME = Object.freeze({
    // Core ink & twilight indigo-plum dungeon surfaces
    inkBlack: '#0b0814',
    shadow: '#06040d',
    scrim: '#090714',
    abyss: '#141026',
    deckBg: '#191430',
    deckInner: '#241d42',
    panelBg: '#221c3d',
    panelRaised: '#2d2652',
    dungeonDark: '#1c1736',
    dungeonBrick: '#28214a',
    dungeonBrickHi: '#393066',
    well: '#120e24',
    readoutFill: '#1a1533',
    readoutBorder: '#4f467a',
    readoutHi: '#857ab8',
    navy: '#221c3d',
    steel: '#4e4578',
    tick: '#7d74ab',
    divider: '#3b3361',

    // Interactive tactile button palette (saturated My Heroes fills)
    btnFill: '#2c5087',
    btnHover: '#3a68ad',
    btnBorder: '#6fa7f2',
    btnHi: '#b8dcff',
    btnLip: '#16294a',

    activeFill: '#1e7391',
    activeHover: '#288eb0',
    activeBorder: '#5ceeff',
    activeHi: '#c4fbff',
    activeLip: '#0e3d4f',

    ctaFill: '#e88c1a',
    ctaHover: '#fa9f28',
    ctaBorder: '#ffe27a',
    ctaHi: '#fff7c4',
    ctaLip: '#823e06',

    goodFill: '#1f8752',
    goodHover: '#29a163',
    goodBorder: '#64f2a8',
    goodHi: '#c7ffe1',
    goodLip: '#0f472b',

    badFill: '#9c283e',
    badHover: '#b8334c',
    badBorder: '#ff7890',
    badHi: '#ffc7d2',
    badLip: '#52111e',

    awakenFill: '#6a32a8',
    awakenHover: '#7f3fc7',
    awakenBorder: '#d9a6ff',
    awakenHi: '#f2deff',
    awakenLip: '#36165c',

    disabledFill: '#231f33',
    disabledBorder: '#423c5c',
    disabledHi: '#5e577d',
    disabledLip: '#14111f',

    // Typography & semantic accents (strictly unified — zero duplicate near-tones)
    ink: '#ffffff',
    cream: '#f5f0ff',
    muted: '#bfb8dc',
    dim: '#847ca6',

    gold: '#f0be4a',
    brightGold: '#ffe27a',
    goldMid: '#d9a234',
    goldDeep: '#4d3210',

    cyan: '#4ce6f5',
    cyanMid: '#36bdd4',
    cyanBright: '#96f6ff',
    cyanDim: '#1c3e4f',
    soulBlue: '#43b8e8',

    arcane: '#7c6eb8',
    arcaneBright: '#c9beff',

    flameOrange: '#f59e38',
    goodBright: '#72f7b2',
    badBright: '#ff8da1',
    crimson: '#ff5274',
    crimsonDim: '#4f182a',
    awakenBright: '#e3bfff',
});

export type UiThemePalette = typeof UI_THEME;
