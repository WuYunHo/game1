import type { BlessingDef, HeroId, MetaSave, RunSettlement, WeaponId } from '../../meta/index';
import type { DeathCause } from '../../core/TutorialFlow';
import type { ControlMode, PixelQuality } from '../combat/CombatHudUi';
import type { SafeAreaInsets } from '../SafeArea';

/** Pages outside a running match. Stateless composer shared by Cocos and Canvas preview. */
export type OutOfMatchPage =
    | 'lobby'
    | 'heroes'
    | 'hero-detail'
    | 'weapons'
    | 'weapon-detail'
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
export type HelpTab = 'basics' | 'combat' | 'meta';
export type MetaGuideStep =
    | 'talent-upgrade'
    | 'go-lobby'
    | 'open-settings'
    | 'settings-inspect'
    | 'start-stage1'
    | null;
export type MatchResult = 'won' | 'lost' | null;
export type HeroModelVersion = 'test' | 'legacy';

export type TutorialResultSummary = {
    rewardRice: number;
    isFirstCompletion: boolean;
    kills: number;
    peakUnits: number;
    elapsed: number;
};

export type UpgradeCelebrationKind =
    | 'hero-unlock'
    | 'hero-upgrade'
    | 'hero-awaken'
    | 'weapon-upgrade'
    | 'weapon-awaken'
    | 'weapon-unlock';

export type UpgradeCelebrationState = {
    kind: UpgradeCelebrationKind;
    targetId: HeroId | WeaponId;
    title: string;
    subtitle: string;
    statPopup: string;
    accent: string;
    elapsed: number;
    duration: number;
    burstId: number;
    isMaxLevel?: boolean;
};

export type OutOfMatchFeedbackEvent =
    | { type: 'hero-unlock'; heroId: HeroId }
    | { type: 'hero-upgrade'; heroId: HeroId; newLevel: number; isMax: boolean }
    | { type: 'hero-awaken'; heroId: HeroId; awakenLevel: number }
    | { type: 'weapon-upgrade'; weaponId: WeaponId; newLevel: number; isMax: boolean }
    | { type: 'weapon-awaken'; weaponId: WeaponId; awakenLevel: number }
    | { type: 'weapon-unlock'; weaponId: WeaponId }
    | { type: 'talent-awaken'; talentId: string; awakenLevel: number }
    | { type: 'error' };

export type AdSlotRemainingMap = {
    revive?: number;
    result_double?: number;
    blessing_all?: number;
    weapon_trial?: number;
};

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
    helpTab?: HelpTab;
    metaGuideStep?: MetaGuideStep;
    tutorialResult?: TutorialResultSummary | null;
    lastDeathCause?: DeathCause;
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
    /** Whether the floating developer debug modal is currently open over the active page. */
    devDebugOpen?: boolean;
    /** Whether the floating stages modal is currently open over the active page. */
    stagesOpen?: boolean;
    /** Whether the floating achievements/archive modal is currently open over the active page. */
    archiveOpen?: boolean;
    /** Whether the floating hero detail modal is currently open over the hero roster. */
    heroDetailOpen?: boolean;
    /** Whether the floating weapon detail modal is currently open over the weapons screen. */
    weaponDetailOpen?: boolean;
    /** 0-based page index inside the single-column archive modal list. */
    archivePage?: number;
    resetConfirmPending?: boolean;
    toast?: string;
    /** True in Cocos runtime when CombatTrack3D renders a live 3D voxel backdrop behind UI. */
    hasLive3dBackdrop?: boolean;
    /** Optional monotonic animation clock (seconds) for gentle ambient glow in 2D preview. */
    clock?: number;
    /** Active exaggerated celebration VFX played when upgrading, awakening, or unlocking a hero/weapon. */
    upgradeFx?: UpgradeCelebrationState | null;
    /** Optional per-frame safe-area override (defaults to global SafeArea insets). */
    safeArea?: Partial<SafeAreaInsets>;
    /** Armed single-run LV.5 trial weapon from RV ad (consumed on next mainline run). */
    trialWeaponId?: WeaponId | null;
    /** Whether post-run RV double-rice or charge-fill has already been claimed for this settlement. */
    resultAdClaimed?: boolean;
    /** True when launched from WeChat sidebar/recent entry and daily +120 rice airdrop is unclaimed. */
    sidebarBonusAvailable?: boolean;
    /** Optional friend daily challenge score passed via share card query. */
    dailyChallengerScore?: number | null;
    /** Remaining daily RV counts per slot for button labels. */
    adSlotRemaining?: AdSlotRemainingMap;
    /** Whether rewarded video ad buttons should be shown (auto-false when adUnitId is unconfigured). */
    rewardedAdsEnabled?: boolean;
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
    navW: 196,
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

