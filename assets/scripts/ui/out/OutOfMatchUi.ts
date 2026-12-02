import type { DrawCommand } from '../combat/ZombieGatePresentation';
import { createDefaultMetaSave } from '../../meta/index';
import { OUT_UI, type ArchiveTab, type HeroTab, type HeroViewportRect, type MatchResult, type OutOfMatchHit, type OutOfMatchPage, type OutOfMatchState } from './OutOfMatchTypes';
import { bottomNav, COLORS, drawBackdrop, framePlaque, heroShowcaseViewport, isWeaponMainScreen, resolveHeroTab, shadowText, topBar, weaponShowcaseViewport } from './OutOfMatchWidgets';
import { lobbyPage } from './pages/LobbyPage';
import { blessingPage } from './pages/BlessingPage';
import { heroRosterPage, talentsPage } from './pages/HeroesPage';
import { weaponsPage } from './pages/ArmoryPage';
import { stagesPage } from './pages/StagesPage';
import { archivePage, helpPage, resultsPage, settingsPage } from './pages/ArchiveAndMiscPages';

export { OUT_UI, heroShowcaseViewport, weaponShowcaseViewport };
export type { ArchiveTab, HeroTab, HeroViewportRect, MatchResult, OutOfMatchHit, OutOfMatchPage, OutOfMatchState };

export function outOfMatchHitTargets(state: OutOfMatchState, playH = 1280): OutOfMatchHit[] {
    const hits: OutOfMatchHit[] = [];
    const dummy: DrawCommand[] = [];
    composeOutOfMatchUi(state, null, playH, hits, dummy);
    return hits;
}

/** Compose all screens outside a running match using the same DrawCommand contract as the combat HUD. */
export function composeOutOfMatchUi(
    state: OutOfMatchState,
    hover: { x: number; y: number } | null = null,
    playH = 1280,
    hitTargets: OutOfMatchHit[] = [],
    commandTarget: DrawCommand[] = [],
): DrawCommand[] {
    const cmds = commandTarget;
    const h = Math.max(960, Math.round(playH));
    const meta = state.meta ?? createDefaultMetaSave();
    const offer = state.blessingOffer ?? [];
    const archiveTab: ArchiveTab = state.archiveTab ?? 'ach';
    const clock = Number.isFinite(state.clock) ? (state.clock as number) : 0;

    drawBackdrop(cmds, state, h, clock);
    topBar(cmds, hitTargets, hover, meta, state.page);
    bottomNav(cmds, hitTargets, hover, state.page, state.heroTab, h);

    const heroTab = resolveHeroTab(state.page, state.heroTab);
    if (isWeaponMainScreen(state.page, state.heroTab)) {
        weaponsPage(cmds, hitTargets, hover, meta, state, h);
    } else {
        switch (state.page) {
            case 'lobby':
                lobbyPage(cmds, hitTargets, hover, meta, Boolean(state.lobbyInfoOpen), h);
                break;
            case 'heroes':
                if (heroTab === 'talents') talentsPage(cmds, hitTargets, hover, meta, h);
                else heroRosterPage(cmds, hitTargets, hover, meta, state, h);
                break;
            case 'blessing':
                blessingPage(cmds, hitTargets, hover, meta, offer, h);
                break;
            case 'talents':
                talentsPage(cmds, hitTargets, hover, meta, h);
                break;
            case 'stages':
                stagesPage(cmds, hitTargets, hover, meta, state.stagePage, h);
                break;
            case 'archive':
                archivePage(cmds, hitTargets, hover, meta, archiveTab, h);
                break;
            case 'results':
                resultsPage(cmds, hitTargets, hover, meta, state, h);
                break;
            case 'settings':
                settingsPage(cmds, hitTargets, hover, state, h);
                break;
            case 'help':
                helpPage(cmds, hitTargets, hover, h);
                break;
        }
    }

    if (state.toast) {
        framePlaque(cmds, 'out-toast', 360, 104, 580, 40, '#142f3e', COLORS.brightGold, COLORS.ctaHi, { raised: false });
        shadowText(cmds, 'out-toast-txt', 360, 104, state.toast, 16, COLORS.brightGold);
    }

    return cmds;
}

