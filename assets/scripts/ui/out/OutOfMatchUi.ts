import type { DrawCommand } from '../combat/ZombieGatePresentation';
import { createDefaultMetaSave } from '../../meta/index';
import { resolveSafeArea } from '../SafeArea';
import {
    OUT_UI, type ArchiveTab, type HelpTab, type HeroModelVersion, type HeroTab, type HeroViewportRect,
    type MatchResult, type MetaGuideStep, type OutOfMatchFeedbackEvent, type OutOfMatchHit,
    type OutOfMatchPage, type OutOfMatchState, type TutorialResultSummary,
    type UpgradeCelebrationKind, type UpgradeCelebrationState,
} from './OutOfMatchTypes';
import {
    bottomNav, COLORS, detailShowcaseViewport, drawBackdrop, framePlaque, heroShowcaseViewport,
    isWeaponMainScreen, resolveHeroTab, shadowText, topBar, weaponShowcaseViewport,
} from './OutOfMatchWidgets';
import { drawUpgradeCelebrationFx } from './UpgradeFxOverlay';
import { drawMetaTutorialSpotlight } from './TutorialOutOverlay';
import { lobbyPage } from './pages/LobbyPage';
import { blessingPage } from './pages/BlessingPage';
import { heroRosterPage, talentsPage } from './pages/HeroesPage';
import { weaponsPage } from './pages/ArmoryPage';
import { heroDetailPage, weaponDetailPage } from './pages/DetailPages';
import { stagesModal } from './pages/StagesPage';
import { archiveModal, devDebugModal, helpPage, resultsPage, settingsModal, settingsPage } from './pages/ArchiveAndMiscPages';

export { OUT_UI, detailShowcaseViewport, heroShowcaseViewport, weaponShowcaseViewport };
export type {
    ArchiveTab, HelpTab, HeroModelVersion, HeroTab, HeroViewportRect, MatchResult, MetaGuideStep,
    OutOfMatchFeedbackEvent, OutOfMatchHit, OutOfMatchPage, OutOfMatchState, TutorialResultSummary,
    UpgradeCelebrationKind, UpgradeCelebrationState,
};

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
    const safe = resolveSafeArea(state.safeArea, h);
    const meta = state.meta ?? createDefaultMetaSave();
    const offer = state.blessingOffer ?? [];
    const archiveTab: ArchiveTab = state.archiveTab ?? 'ach';
    const clock = Number.isFinite(state.clock) ? (state.clock as number) : 0;

    const stagesOpen = Boolean(state.stagesOpen) || state.page === 'stages';
    const archiveOpen = Boolean(state.archiveOpen) || state.page === 'archive';
    const heroDetailOpen = Boolean(state.heroDetailOpen) || state.page === 'hero-detail';
    const weaponDetailOpen = Boolean(state.weaponDetailOpen) || state.page === 'weapon-detail';
    const blockingModalOpen = Boolean(state.devDebugOpen) || Boolean(state.settingsOpen) || stagesOpen || archiveOpen;

    const basePage: OutOfMatchPage = state.page === 'hero-detail'
        ? 'heroes'
        : state.page === 'weapon-detail'
            ? 'weapons'
            : state.page;
    const baseState: OutOfMatchState = basePage === state.page ? state : { ...state, page: basePage };

    drawBackdrop(cmds, baseState, h, clock, safe);
    topBar(cmds, hitTargets, hover, meta, basePage, safe, Boolean(state.settingsOpen || state.devDebugOpen), stagesOpen, archiveOpen);
    bottomNav(cmds, hitTargets, hover, basePage, state.heroTab, h, safe, clock, meta);

    const heroTab = resolveHeroTab(basePage, state.heroTab);
    if (isWeaponMainScreen(basePage, state.heroTab)) {
        weaponsPage(cmds, hitTargets, hover, meta, baseState, h, safe);
    } else {
        switch (basePage) {
            case 'lobby':
                lobbyPage(cmds, hitTargets, hover, meta, Boolean(state.lobbyInfoOpen), h, safe, clock, baseState);
                break;
            case 'heroes':
                if (heroTab === 'talents') talentsPage(cmds, hitTargets, hover, meta, h, safe);
                else heroRosterPage(cmds, hitTargets, hover, meta, baseState, h, safe);
                break;
            case 'blessing':
                blessingPage(cmds, hitTargets, hover, meta, offer, h, safe, baseState);
                break;
            case 'talents':
                talentsPage(cmds, hitTargets, hover, meta, h, safe);
                break;
            case 'stages':
                lobbyPage(cmds, hitTargets, hover, meta, false, h, safe, clock, baseState);
                break;
            case 'archive':
                lobbyPage(cmds, hitTargets, hover, meta, false, h, safe, clock, baseState);
                break;
            case 'results':
                resultsPage(cmds, hitTargets, hover, meta, baseState, h, safe);
                break;
            case 'settings':
                settingsPage(cmds, hitTargets, hover, baseState, h, safe);
                break;
            case 'help':
                helpPage(cmds, hitTargets, hover, h, safe, state.helpTab ?? 'basics');
                break;
        }
    }

    if (state.devDebugOpen) {
        hitTargets.length = 0;
        devDebugModal(cmds, hitTargets, hover, meta, h, safe);
    } else if (state.settingsOpen) {
        hitTargets.length = 0;
        settingsModal(cmds, hitTargets, hover, state, h, safe);
        if (state.metaGuideStep === 'settings-inspect') {
            drawMetaTutorialSpotlight(cmds, hitTargets, hover, state.metaGuideStep, h, clock, safe);
        }
    } else if (stagesOpen) {
        hitTargets.length = 0;
        stagesModal(cmds, hitTargets, hover, meta, state.stagePage, h, safe);
    } else if (archiveOpen) {
        hitTargets.length = 0;
        archiveModal(cmds, hitTargets, hover, meta, archiveTab, state.archivePage ?? 0, h, safe);
    } else if (heroDetailOpen) {
        hitTargets.length = 0;
        heroDetailPage(cmds, hitTargets, hover, meta, state, h, safe);
    } else if (weaponDetailOpen) {
        hitTargets.length = 0;
        weaponDetailPage(cmds, hitTargets, hover, meta, state, h, safe);
    } else if (state.metaGuideStep && state.metaGuideStep !== 'settings-inspect') {
        drawMetaTutorialSpotlight(cmds, hitTargets, hover, state.metaGuideStep, h, clock, safe);
    }

    if (state.upgradeFx && !blockingModalOpen) {
        const fxVp = (heroDetailOpen || weaponDetailOpen)
            ? detailShowcaseViewport(h, safe)
            : isWeaponMainScreen(basePage, state.heroTab)
                ? weaponShowcaseViewport(h, safe)
                : heroShowcaseViewport(h, safe);
        drawUpgradeCelebrationFx(cmds, state.upgradeFx, fxVp, h);
    }

    if (state.toast && !state.upgradeFx) {
        const toastY = (state.settingsOpen && state.metaGuideStep === 'settings-inspect')
            ? safe.top + 38
            : 104 + safe.top;
        framePlaque(cmds, 'out-toast', 360, toastY, 580, 40, COLORS.navy, COLORS.brightGold, COLORS.ctaHi, { raised: false, rivets: true, rivetColor: COLORS.brightGold });
        shadowText(cmds, 'out-toast-txt', 360, toastY, state.toast, 16, COLORS.brightGold);
    }

    return cmds;
}

