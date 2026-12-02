require('../tools/typescript.cjs').register();
const {
    ZombieGateModel, ZG_RULES, WEAPONS, gateLabel, ENEMY_STATS,
} = require('../assets/scripts/core/ZombieGateModel.ts');
const { GATE_DEFS, WEAPON_CRATE_DEFS, resolveGateDef } = require('../assets/scripts/core/ZombieGateConfig.ts');
const {
    composeZombieGate, laneToX, worldToScreenY, laneFromX, BOARD_COLS, BORDER_LEFT, BORDER_RIGHT,
    GATE_COLS_LEFT, GATE_COLS_RIGHT, TILE_W, FISH_DRAW_PX, ENEMY_DRAW_PX, TANK_DRAW_PX,
} = require('../assets/scripts/ui/combat/ZombieGatePresentation.ts');

const play = () => {
    const m = new ZombieGateModel();
    m.start(1, { skipIntro: true });
    return m;
};

const enemy = (partial = {}) => ({
    id: 1, lane: 1, displayLane: 1, y: 4, ox: 0,
    bobX: 0, bobY: 0, hopT: 0, pauseTimer: 1,
    fromBobX: 0, fromBobY: 0, toBobX: 0, toBobY: 0,
    hp: 3, maxHp: 3, touchCost: 1, speed: 1.5,
    state: 'idle', kind: 'normal', laneStepTimer: 0, hitFlash: 0,
    ...partial,
});

const gate = (partial) => {
    const def = resolveGateDef(partial.defId || 'add3');
    const lane = partial.lane ?? (partial.side === 'right' ? 2 : 0);
    return {
        id: 1, row: 1, side: 'left', lane, resolved: false, resolveFlash: 0,
        defId: def.id, kind: def.kind, value: def.value, label: def.label, good: def.good,
        ...partial,
        lane,
    };
};

module.exports = {
    ZombieGateModel, ZG_RULES, WEAPONS, gateLabel, ENEMY_STATS,
    GATE_DEFS, WEAPON_CRATE_DEFS, resolveGateDef,
    composeZombieGate, laneToX, worldToScreenY, laneFromX, BOARD_COLS, BORDER_LEFT, BORDER_RIGHT,
    GATE_COLS_LEFT, GATE_COLS_RIGHT, TILE_W, FISH_DRAW_PX, ENEMY_DRAW_PX, TANK_DRAW_PX,
    play, enemy, gate,
};
