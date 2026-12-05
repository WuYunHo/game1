import type { BlessingDef, HeroId, MetaSave, RunSettlement, WeaponId } from '../../meta/index';
import type { ControlMode, PixelQuality } from '../combat/CombatHudUi';
import type { SafeAreaInsets } from '../SafeArea';

/** Pages outside a running match. Stateless composer shared by Cocos and Canvas preview. */
export type OutOfMatchPage =
    | 'lobby'
    | 'heroes'
    | 'weapons'
    | 'blessing'
    | 'talents'
    | 'armory'
    | 'stages'
    | 'archive'
    | 'results'
    | 'settings'
    | 'help';

export type HeroTab = 'roster' | 'talents' | 'armory';
export type ArchiveTab = 'ach' | 'bless';
export type MatchResult = 'won' | 'lost' | null;
export type HeroModelVersion = 'test' | 'legacy';

export type OutOfMatchState = {
    page: OutOfMatchPage;
    /** Whether the lightweight pre-battle info drawer above the Lobby Start CTA is expanded. */
    lobbyInfoOpen?: boolean;
    heroTab?: HeroTab;
    /** Currently previewed hero inside the Hero Main Screen (independent of deployed meta.selectedHero). */
    previewHeroId?: HeroId;
    /** Currently previewed meme weapon inside the Weapon Main Screen (independent of equipped meta.selectedWeapon). */
    previewWeaponId?: WeaponId;
    /** 0-based chapter page index inside the infinite stages browser. */
    stagePage?: number;
    archiveTab?: ArchiveTab;
    meta?: MetaSave;
    blessingOffer?: BlessingDef[];
    lastSettlement?: RunSettlement | null;
    result?: MatchResult;
    bestScore?: number;
    selectedWeaponTier?: number | WeaponId;
    score?: number;
    kills?: number;
    peakUnits?: number;
    elapsed?: number;
    controlMode?: ControlMode;
    pixelQuality?: PixelQuality;
    /** Active 3D hero voxel model set: 'test' (high-detail HeroVoxelsTest) or 'legacy' (original HeroVoxels). */
    heroModelVersion?: HeroModelVersion;
    /** Whether the floating settings modal is currently open over the active page. */
    settingsOpen?: boolean;
    resetConfirmPending?: boolean;
    toast?: string;
    /** True in Cocos runtime when CombatTrack3D renders a live 3D voxel backdrop behind UI. */
    hasLive3dBackdrop?: boolean;
    /** Optional monotonic animation clock (seconds) for gentle ambient glow in 2D preview. */
    clock?: number;
    /** Optional per-frame safe-area override (defaults to global SafeArea insets). */
    safeArea?: Partial<SafeAreaInsets>;
};

export type OutOfMatchHit = {
    id: string;
    x0: number;
    x1: number;
    y0: number;
    y1: number;
};

export const OUT_UI = Object.freeze({
    width: 720,
    topBarY: 50,
    navW: 124,
    navH: 84,
    buttonW: 354,
    buttonH: 78,
    panelW: 648,
});

export type HeroViewportRect = {
    x: number;
    y: number;
    w: number;
    h: number;
    x0: number;
    x1: number;
    y0: number;
    y1: number;
};

