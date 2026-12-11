const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
    ZombieGateModel,
    composeZombieGate,
    enemy,
    gate,
} = require('./helpers.cjs');
const {
    BLESSING_DEFS,
    TUTORIAL_REWARD_RICE,
    createDefaultMetaSave,
    sanitizeMetaSave,
    shouldAutoLaunchTutorial,
    shouldGuidePostTutorialMeta,
    completeMetaTutorial,
    markMetaTutorialTipSeen,
    rollBlessingOffer,
} = require('../assets/scripts/meta/index.ts');
const { MetaProgressService, createMemoryStorageAdapter } = require('../assets/scripts/meta/MetaProgressService.ts');
const { OutOfMatchController } = require('../assets/scripts/ui/out/OutOfMatchController.ts');
const { composeOutOfMatchUi, outOfMatchHitTargets } = require('../assets/scripts/ui/out/OutOfMatchUi.ts');
const {
    TUTORIAL_BLESSINGS,
    TUTORIAL_LAYOUT,
    buildTutorialCombatCue,
    evaluateCombatMicroTip,
    formatDefeatTip,
} = require('../assets/scripts/core/TutorialFlow.ts');
const {
    TUTORIAL_BLESSING_COUNT,
    tutorialBlessingCardHit,
    tutorialSkipHit,
} = require('../assets/scripts/ui/combat/TutorialOverlay.ts');
const {
    controlIconHit,
    pauseIconHit,
} = require('../assets/scripts/ui/combat/CombatHudUi.ts');

const FORBIDDEN_BRAND_RE = /deepseek|chatgpt|claude|gemini|grok/i;

function assertValidHitsAndCommands(cmds, hits, label, playH) {
    const ids = cmds.map(c => c.id);
    assert.equal(new Set(ids).size, ids.length, `duplicate DrawCommand ids on ${label}`);
    for (const c of cmds) {
        if (typeof c.text === 'string') {
            assert.equal(FORBIDDEN_BRAND_RE.test(c.text), false, `forbidden brand text "${c.text}" on ${label}`);
        }
    }
    for (let i = 0; i < hits.length; i++) {
        const a = hits[i];
        assert.ok(a.x0 < a.x1 && a.y0 < a.y1, `invalid hit ${a.id} on ${label}`);
        assert.ok(a.x0 >= 0 && a.x1 <= 720 && a.y0 >= 0 && a.y1 <= playH, `hit ${a.id} out of bounds on ${label}`);
        for (let j = i + 1; j < hits.length; j++) {
            const b = hits[j];
            const overlap = a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
            assert.equal(overlap, false, `overlapping hits ${a.id} and ${b.id} on ${label}`);
        }
    }
}

test('tutorial persistence auto-launches on fresh save and exempts returning legacy saves', () => {
    const fresh = createDefaultMetaSave();
    assert.equal(fresh.tutorial.completed, false);
    assert.equal(fresh.tutorial.rewardClaimed, false);
    assert.equal(shouldAutoLaunchTutorial(fresh), true);
    assert.equal(shouldGuidePostTutorialMeta(fresh), false);

    // Returning legacy save (missing tutorial key, runs > 0) must never force tutorial
    const legacyRaw = { ...fresh, stats: { ...fresh.stats, runs: 3 }, highestClearedStage: 2 };
    delete legacyRaw.tutorial;
    const migrated = sanitizeMetaSave(legacyRaw);
    assert.equal(migrated.tutorial.completed, true);
    assert.equal(migrated.tutorial.metaGuided, true);
    assert.equal(shouldAutoLaunchTutorial(migrated), false);

    // First completion awards 60 rice once; replay awards 0 extra rice
    const first = completeMetaTutorial(fresh, { grantReward: true });
    assert.equal(first.rewardRice, TUTORIAL_REWARD_RICE);
    assert.equal(first.save.rice, 60);
    assert.equal(first.save.tutorial.completed, true);
    assert.equal(first.save.tutorial.rewardClaimed, true);
    assert.equal(shouldAutoLaunchTutorial(first.save), false);
    assert.equal(shouldGuidePostTutorialMeta(first.save), true);

    const replay = completeMetaTutorial(first.save, { grantReward: true });
    assert.equal(replay.rewardRice, 0);
    assert.equal(replay.save.rice, 60);

    // Seen tips are deduplicated and sanitized cleanly
    let tipped = markMetaTutorialTipSeen(first.save, 'guardian_choice');
    tipped = markMetaTutorialTipSeen(tipped, 'guardian_choice');
    assert.deepEqual(tipped.tutorial.seenTips, ['guardian_choice']);
});

test('Stage-0 tutorial runs all 5 scripted steps including opening 3-choose-1, soft-pause, wave clear, and zero-death protection', () => {
    // Verify curated Stage-0 blessings stay in exact parity with MetaDefs BLESSING_DEFS
    assert.equal(TUTORIAL_BLESSINGS.length, 3);
    assert.equal(TUTORIAL_BLESSING_COUNT, 3);
    for (const tb of TUTORIAL_BLESSINGS) {
        const real = BLESSING_DEFS.find(b => b.id === tb.id);
        assert.ok(real, `tutorial blessing ${tb.id} must exist in BLESSING_DEFS`);
        assert.equal(tb.name, real.name);
        assert.equal(tb.benefitText, real.benefitText);
        assert.equal(tb.costText, real.costText);
    }

    const m = new ZombieGateModel();
    m.startTutorial({ skipIntro: true });
    assert.equal(m.tutorialMode, true);
    assert.equal(m.stage, 0);
    assert.equal(m.unitCount, TUTORIAL_LAYOUT.startUnits);
    assert.equal(m.playerCol, TUTORIAL_LAYOUT.startCol);
    assert.equal(m.tutorialStep, 'pick_blessing');
    assert.equal(m.tutorialBlessingPicked, false);
    assert.equal(m.tutorialTimeScale, 0);
    assert.equal(m.tutorialWaitingAction, true);

    // Step 1 (pick_blessing): world stays frozen on starting line; lane shifts & skills are blocked until chosen
    m.tick(0.05);
    m.tick(0.05);
    assert.equal(m.playerY, 0);
    assert.equal(m.elapsed, 0);
    m.setLane(0);
    m.shiftLane(-1);
    assert.equal(m.playerCol, TUTORIAL_LAYOUT.startCol, 'lane shift should be ignored while picking opening blessing');
    assert.equal(m.canUseSkillSlot(0), false, 'skills should be disabled while picking opening blessing');
    const cue0 = buildTutorialCombatCue(m, 'gesture');
    assert.equal(cue0.step, 'pick_blessing');
    assert.equal(cue0.stepIndex, 1);
    assert.equal(cue0.totalSteps, 5);

    // Picking card 0 (鱼群冲锋: 开局人数 +2) immediately applies +2 units and advances to move_gate
    assert.equal(m.pickTutorialBlessing(0), true);
    assert.equal(m.pickTutorialBlessing(1), false, 'cannot pick a second tutorial blessing');
    assert.equal(m.tutorialBlessingPicked, true);
    assert.equal(m.tutorialBlessingId, 'extra_squad_risk');
    assert.equal(m.tutorialStep, 'move_gate');
    assert.equal(m.unitCount, TUTORIAL_LAYOUT.startUnits + 2);

    // Verify the other 2 opening choices also apply real modifiers cleanly
    const mFast = new ZombieGateModel();
    mFast.startTutorial({ skipIntro: true });
    const baseInterval = mFast.weapon.interval;
    assert.equal(mFast.pickTutorialBlessing(1), true);
    assert.ok(mFast.weapon.interval < baseInterval, '过载水压 should speed up fire interval');

    const mHeavy = new ZombieGateModel();
    mHeavy.startTutorial({ skipIntro: true });
    const baseDmg = mHeavy.weapon.damage;
    assert.equal(mHeavy.pickTutorialBlessing(2), true);
    assert.ok(mHeavy.weapon.damage > baseDmg, '重型弹头 should boost weapon damage');

    // Step 2: Staying in middle lane engages soft-pause before the +3/-1 gate
    for (let i = 0; i < 120 && !m.tutorialWaitingAction; i++) m.tick(0.05);
    assert.equal(m.tutorialStep, 'move_gate');
    assert.equal(m.tutorialWaitingAction, true);
    assert.ok(m.tutorialTimeScale < 0.2, `expected slow-mo on Step 2, got ${m.tutorialTimeScale}`);
    const cue1 = buildTutorialCombatCue(m, 'gesture');
    assert.equal(cue1.step, 'move_gate');
    assert.equal(cue1.stepIndex, 2);
    assert.equal(cue1.totalSteps, 5);
    assert.equal(cue1.targetLane, 0);
    assert.equal(cue1.gestureDir, -1);

    // Moving to lane 0 immediately restores normal speed and crosses +3 (+1 hero passive = +4 -> 8 units with 鱼群冲锋)
    m.setLane(0);
    for (let i = 0; i < 160 && m.tutorialStep === 'move_gate'; i++) m.tick(0.05);
    assert.equal(m.tutorialStep, 'break_crate');
    assert.ok(m.unitCount >= 8, `expected squad growth after +3 gate with opening +2 blessing, got ${m.unitCount}`);

    // Step 3: Move to lane 2 to shatter the 10-HP dual crate
    m.setLane(2);
    for (let i = 0; i < 220 && m.tutorialStep === 'break_crate'; i++) m.tick(0.05);
    assert.equal(m.tutorialStep, 'shoot_gate');
    assert.equal(m.weaponTier, 1, 'should evolve weapon to tier 1 after breaking tutorial crate');

    // Step 4: Align on middle lane (lane 1) and shoot the -1 red gate into a green gate
    m.setLane(1);
    let sawUpgradedGate = false;
    for (let i = 0; i < 280 && m.tutorialStep === 'shoot_gate'; i++) {
        m.tick(0.05);
        const midGate = m.gates.find(g => Math.abs(g.row - TUTORIAL_LAYOUT.step3GateRow) < 0.25 && g.lane === 1);
        if (midGate && midGate.good) sawUpgradedGate = true;
    }
    assert.equal(sawUpgradedGate, true, 'shooting tutorial -1 gate should flip it green');
    assert.equal(m.tutorialStep, 'cast_wave');

    // Step 5: Wait for climax horde spotlight, auto-charged wave ultimate (slot 0 for 1-skill fish), then cast Wave to clear & win
    for (let i = 0; i < 200 && !m.tutorialWaitingAction; i++) m.tick(0.05);
    assert.equal(m.tutorialStep, 'cast_wave');
    assert.equal(m.skillCount, 1);
    assert.equal(m.canUseSkillSlot(0), true, 'tutorial Step 5 should auto-charge hero ultimate');
    assert.equal(m.canUseSkill('wave'), true, 'tutorial Step 5 should auto-charge Wave ultimate');
    const cue4 = buildTutorialCombatCue(m, 'gesture');
    assert.equal(cue4.stepIndex, 5);
    assert.equal(cue4.highlightSkill, 0);

    assert.equal(m.triggerSkillSlot(0), true);
    assert.ok(m.kills >= 9, `wave should clear tutorial horde, kills=${m.kills}`);
    assert.equal(m.feverActive, true, 'wave wipe should trigger 8-kill Fever');

    // Replaying tutorial with a 3-skill hero highlights slot 2 (its charge ultimate)
    const mCatTut = new ZombieGateModel();
    mCatTut.startTutorial({ skipIntro: true, runMods: { heroId: 'cat' } });
    mCatTut.pickTutorialBlessing(0);
    mCatTut.tutorialStep = 'cast_wave';
    mCatTut.playerY = TUTORIAL_LAYOUT.step4PromptY;
    const cueCat4 = buildTutorialCombatCue(mCatTut, 'gesture');
    assert.equal(cueCat4.highlightSkill, 2);

    for (let i = 0; i < 200 && m.phase === 'playing'; i++) m.tick(0.05);
    assert.equal(m.phase, 'won');
    assert.ok(m.unitCount >= 1);

    // Zero-death guard: even if forced through heavy negative damage in tutorial mode, unitCount floors at 1
    const safeM = new ZombieGateModel();
    safeM.startTutorial({ skipIntro: true });
    safeM.pickTutorialBlessing(2);
    safeM.unitCount = 1;
    safeM.gates = [gate({ id: 901, row: 1, lane: 1, side: 'left', defId: 'sub10', shootable: false })];
    safeM.playerY = 0.9;
    safeM.tick(0.05);
    assert.equal(safeM.phase, 'playing');
    assert.equal(safeM.unitCount, 1);
});

test('tutorial combat overlay, opening 3-choose-1 cards, skip button, and contextual micro-tips render cleanly without collisions', () => {
    const m = new ZombieGateModel();
    m.startTutorial({ skipIntro: true });
    m.tick(0.05);

    // Verify opening 3-choose-1 cards render cleanly and never collide with Skip / Pause / Control across heights & safe areas
    const safeCases = [
        { top: 0, bottom: 0, left: 0, right: 0 },
        { top: 60, bottom: 34, left: 20, right: 20 },
    ];
    for (const playH of [960, 1280, 1520]) {
        for (const safe of safeCases) {
            const skip = tutorialSkipHit(safe);
            const ctrl = controlIconHit(safe);
            const pause = pauseIconHit(safe);
            const blessHits = [0, 1, 2].map(i => ({ id: `tut-bless-${i}`, ...tutorialBlessingCardHit(i, playH, safe) }));
            const allCombatHits = [
                { id: 'skip', ...skip },
                { id: 'ctrl', ...ctrl },
                { id: 'pause', ...pause },
                ...blessHits,
            ];
            assertValidHitsAndCommands([], allCombatHits, `tutorial pick_blessing hits h=${playH} top=${safe.top}`, playH);
        }
    }

    for (const controlMode of ['gesture', 'buttons']) {
        const cmds = composeZombieGate(m, null, { open: false, rows: [] }, { left: false, right: false }, {
            controlMode,
            controlPopupOpen: false,
            paused: false,
        });
        assertValidHitsAndCommands(cmds, [], `tutorial pick_blessing (${controlMode})`, 1280);
        assert.ok(cmds.some(c => c.id === 'tut-bless-card-0'));
        assert.ok(cmds.some(c => c.id === 'tut-bless-card-1'));
        assert.ok(cmds.some(c => c.id === 'tut-bless-card-2'));
        assert.ok(cmds.some(c => c.id === 'tut-bless-arrow' && c.kind === 'graphicsBatch'));
        assert.ok(cmds.some(c => c.id === 'tut-skip-btn'));
        assert.equal(cmds.some(c => c.id === 'padL'), false, 'move pad should stay hidden during opening 3-choose-1');
    }

    // Pick opening blessing -> advances to move_gate lane arrows
    assert.equal(m.pickTutorialBlessing(0), true);
    m.playerY = 3.5;
    m.tick(0.05);

    const skip = tutorialSkipHit();
    const ctrl = controlIconHit();
    const pause = pauseIconHit();
    assert.equal(skip.x1 < ctrl.x0 || skip.y0 > ctrl.y1, true, 'skip button must not overlap control icon');
    assert.equal(skip.x1 < pause.x0 || skip.y0 > pause.y1, true, 'skip button must not overlap pause icon');

    for (const controlMode of ['gesture', 'buttons']) {
        const cmds = composeZombieGate(m, null, { open: false, rows: [] }, { left: false, right: false }, {
            controlMode,
            controlPopupOpen: false,
            paused: false,
        });
        assertValidHitsAndCommands(cmds, [], `tutorial combat (${controlMode})`, 1280);
        assert.ok(cmds.some(c => c.id === 'tut-skip-btn'));
        assert.ok(cmds.some(c => c.id === 'tut-banner'));
        assert.ok(cmds.some(c => c.id === 'tut-move-arrow' && c.kind === 'graphicsBatch'));
        assert.ok(cmds.some(c => c.id === 'tut-target-arrow' && c.kind === 'graphicsBatch'));
        assert.equal(cmds.some(c => c.id === 'hudBoardOrb'), false, 'leaderboard orb should hide during tutorial');
    }

    // Aligned on target lane -> renders upward confirmation chevron stream instead of lateral move arrow
    m.setLane(0);
    m.tick(0.05);
    const alignedCmds = composeZombieGate(m, null, { open: false, rows: [] }, { left: false, right: false }, {
        controlMode: 'gesture',
        controlPopupOpen: false,
        paused: false,
    });
    assertValidHitsAndCommands(alignedCmds, [], 'tutorial aligned stream', 1280);
    assert.ok(alignedCmds.some(c => c.id === 'tut-align-stream' && c.kind === 'graphicsBatch'));

    // Step 5 (cast_wave) -> renders skill corner reticles, downward chevron stream, and bouncing arrow
    const m4 = new ZombieGateModel();
    m4.startTutorial({ skipIntro: true });
    m4.pickTutorialBlessing(0);
    m4.playerY = TUTORIAL_LAYOUT.step4PromptY;
    m4.tick(0.05);
    const waveCmds = composeZombieGate(m4, null, { open: false, rows: [] }, { left: false, right: false }, {
        controlMode: 'gesture',
        controlPopupOpen: false,
        paused: false,
    });
    assertValidHitsAndCommands(waveCmds, [], 'tutorial step 5 skill arrow', 1280);
    assert.ok(waveCmds.some(c => c.id === 'tut-sk-reticles' && c.kind === 'graphicsBatch'));
    assert.ok(waveCmds.some(c => c.id === 'tut-sk-stream' && c.kind === 'graphicsBatch'));
    assert.ok(waveCmds.some(c => c.id === 'tut-sk-arrow' && c.kind === 'graphicsBatch'));

    // Contextual micro-tips on regular Stage 1 runs
    const normal = new ZombieGateModel();
    normal.start(1, { skipIntro: true });
    normal.enemies = [enemy({ id: 701, lane: 2, y: normal.playerY + 8, kind: 'guardian', hp: 1800, maxHp: 1800 })];
    const guardTip = evaluateCombatMicroTip(normal, [], 'gesture');
    assert.equal(guardTip?.id, 'guardian_choice');
    assert.ok(guardTip.text.includes('巨鼠'));
    assert.equal(evaluateCombatMicroTip(normal, ['guardian_choice'], 'gesture'), null);

    normal.enemies = [enemy({ id: 702, lane: 1, y: normal.playerY + 7, kind: 'rusher', dashState: 'windup' })];
    assert.equal(evaluateCombatMicroTip(normal, [], 'gesture')?.id, 'rusher_dash');

    normal.enemies = [];
    normal.enemyProjectiles = [{ id: 703, lane: 1, y: normal.playerY + 5, speed: 4, damage: 1, color: '#8ef056' }];
    assert.equal(evaluateCombatMicroTip(normal, [], 'gesture')?.id, 'spitter_proj');

    const tipCmds = composeZombieGate(normal, null, { open: false, rows: [] }, { left: false, right: false }, {
        controlMode: 'gesture',
        controlPopupOpen: false,
        paused: false,
        microTip: { id: 'guardian_choice', text: guardTip.text, accent: guardTip.accent, timer: 2.0, maxTimer: 3.0 },
    });
    assertValidHitsAndCommands(tipCmds, [], 'combat micro-tip', 1280);
    assert.ok(tipCmds.some(c => c.id === 'microtip-txt'));
});

test('post-tutorial meta spotlight loop, replay entry, help tabs, and cause-specific defeat tips', () => {
    const svc = new MetaProgressService(createMemoryStorageAdapter());
    const ctrl = new OutOfMatchController(svc);
    const model = new ZombieGateModel();

    assert.equal(ctrl.shouldAutoStartTutorial(), true);
    ctrl.startTutorialRun(model);
    assert.equal(model.tutorialMode, true);

    // Complete tutorial -> receive 60 rice -> results page shows tutorial completion view
    model.phase = 'won';
    model.kills = 12;
    model.peakUnits = 10;
    model.elapsed = 24;
    const res = ctrl.recordRunResult(model);
    assert.equal(res.isTutorial, true);
    assert.equal(res.tutorialRewardRice, 60);
    assert.equal(svc.getState().rice, 60);
    assert.equal(ctrl.page, 'results');

    for (const playH of [960, 1280, 1520]) {
        const st = ctrl.toViewState(model, { controlMode: 'gesture' });
        const cmds = composeOutOfMatchUi(st, null, playH);
        const hits = outOfMatchHitTargets(st, playH);
        assertValidHitsAndCommands(cmds, hits, `tutorial results h=${playH}`, playH);
        assert.ok(hits.some(h => h.id === 'tutorial-go-upgrade'));
    }

    // Step 2.1: Click 'tutorial-go-upgrade' -> lands on talents with spotlight on squad_start
    ctrl.handleAction('tutorial-go-upgrade');
    assert.equal(ctrl.page, 'heroes');
    assert.equal(ctrl.heroTab, 'talents');
    assert.equal(ctrl.metaGuideStep, 'talent-upgrade');
    assert.equal(ctrl.tick(0.05), true, 'tick() must mark UI dirty while animated meta guide arrow is active');
    for (const playH of [960, 1280, 1520]) {
        const st = ctrl.toViewState(model, { controlMode: 'gesture' });
        const cmds = composeOutOfMatchUi(st, null, playH);
        const hits = outOfMatchHitTargets(st, playH);
        assertValidHitsAndCommands(cmds, hits, `meta guide talent-upgrade h=${playH}`, playH);
        assert.ok(cmds.some(c => c.id === 'mguide-reticles' && c.kind === 'graphicsBatch'));
        assert.ok(cmds.some(c => c.id === 'mguide-stream' && c.kind === 'graphicsBatch'));
        assert.ok(cmds.some(c => c.id === 'mguide-arrow' && c.kind === 'graphicsBatch'));
        assert.deepEqual(hits.map(h => h.id).sort(), ['tutorial-skip-meta', 'upgrade-talent-squad_start']);
    }

    // Verify dynamic arrow fill signature updates over time so Cocos redraws every animation frame
    const arrowBefore = composeOutOfMatchUi(ctrl.toViewState(model, { controlMode: 'gesture' }), null, 1280)
        .find(c => c.id === 'mguide-arrow').fill;
    ctrl.tick(0.2);
    const arrowAfter = composeOutOfMatchUi(ctrl.toViewState(model, { controlMode: 'gesture' }), null, 1280)
        .find(c => c.id === 'mguide-arrow').fill;
    assert.notEqual(arrowBefore, arrowAfter, 'animated out-of-match arrow must advance across ticks');

    // Upgrade squad_start (35 rice) -> advances spotlight to 'go-lobby'
    ctrl.handleAction('upgrade-talent-squad_start');
    assert.equal(svc.getState().talents.squad_start, 1);
    assert.equal(svc.getState().rice, 25);
    assert.equal(ctrl.metaGuideStep, 'go-lobby');

    // Click 'lobby' -> advances spotlight to 'open-settings' (top-right Settings gear)
    ctrl.handleAction('lobby');
    assert.equal(ctrl.page, 'lobby');
    assert.equal(ctrl.metaGuideStep, 'open-settings');
    for (const playH of [960, 1280, 1520]) {
        const stOpenSet = ctrl.toViewState(model, { controlMode: 'gesture' });
        const cmds = composeOutOfMatchUi(stOpenSet, null, playH);
        const hits = outOfMatchHitTargets(stOpenSet, playH);
        assertValidHitsAndCommands(cmds, hits, `meta guide open-settings h=${playH}`, playH);
        assert.deepEqual(hits.map(h => h.id).sort(), ['settings', 'tutorial-skip-meta']);
        const skipBtn = hits.find(h => h.id === 'tutorial-skip-meta');
        assert.ok(skipBtn.x1 < 360, 'skip button should shift to top-left when spotlighting top-right settings');
    }

    // Click 'settings' -> opens Settings modal with lightweight non-blocking 'settings-inspect' guide
    ctrl.handleAction('settings');
    assert.equal(ctrl.settingsOpen, true);
    assert.equal(ctrl.metaGuideStep, 'settings-inspect');
    for (const playH of [960, 1280, 1520]) {
        for (const safeArea of [undefined, { top: 54, bottom: 34, left: 16, right: 16 }]) {
            const stSet = { ...ctrl.toViewState(model, { controlMode: 'gesture' }), safeArea };
            const cmds = composeOutOfMatchUi(stSet, null, playH);
            const hits = outOfMatchHitTargets(stSet, playH);
            assertValidHitsAndCommands(cmds, hits, `meta guide settings-inspect h=${playH} top=${safeArea?.top ?? 0}`, playH);
            assert.deepEqual(
                hits.map(h => h.id).sort(),
                ['setting-0', 'setting-quality', 'settings-close', 'settings-guide-done', 'tutorial-skip-meta'],
            );
            assert.ok(cmds.some(c => c.id === 'mguide-reticles' && c.kind === 'graphicsBatch'));
            assert.ok(cmds.some(c => c.id === 'mguide-set-done'));
            assert.ok(cmds.some(c => c.id === 'mguide-set-veil'));
        }
    }

    // Player can freely try toggling control mode or pixel quality while inside settings-inspect without getting kicked out
    let toggledMode = 'gesture';
    let cycledQuality = '1';
    ctrl.handleAction('setting-0', {
        onToggleControlMode: () => {
            toggledMode = toggledMode === 'gesture' ? 'buttons' : 'gesture';
            return toggledMode;
        },
    });
    ctrl.handleAction('setting-quality', {
        onCyclePixelQuality: () => {
            cycledQuality = cycledQuality === '1' ? '1/2' : '1';
            return cycledQuality;
        },
    });
    assert.equal(toggledMode, 'buttons');
    assert.equal(cycledQuality, '1/2');
    assert.equal(ctrl.settingsOpen, true);
    assert.equal(ctrl.metaGuideStep, 'settings-inspect');

    // Clicking 'settings-guide-done' (or 'settings-close') closes Settings and advances spotlight to 'start-stage1'
    ctrl.handleAction('settings-guide-done');
    assert.equal(ctrl.settingsOpen, false);
    assert.equal(ctrl.page, 'lobby');
    assert.equal(ctrl.metaGuideStep, 'start-stage1');
    const stLobby = ctrl.toViewState(model, { controlMode: 'buttons' });
    const lobbyHits = outOfMatchHitTargets(stLobby, 1280);
    assert.deepEqual(lobbyHits.map(h => h.id).sort(), ['start-flow', 'tutorial-skip-meta']);

    // Verify closing via top-right X ('settings-close') also advances from settings-inspect -> start-stage1
    ctrl.settingsOpen = true;
    ctrl.metaGuideStep = 'settings-inspect';
    ctrl.handleAction('settings-close');
    assert.equal(ctrl.settingsOpen, false);
    assert.equal(ctrl.metaGuideStep, 'start-stage1');

    // Click 'start-flow' -> completes meta guide and opens BlessingPage with beginner recommendation badge
    ctrl.handleAction('start-flow');
    assert.equal(ctrl.metaGuideStep, null);
    assert.equal(svc.getState().tutorial.metaGuided, true);
    assert.equal(ctrl.page, 'blessing');
    const blessState = ctrl.toViewState(model, { controlMode: 'gesture' });
    const blessCmds = composeOutOfMatchUi(blessState, null, 1280);
    assert.ok(blessCmds.some(c => typeof c.text === 'string' && c.text.includes('新手推荐')));

    // Upgraded 3-tab helpPage & replay-tutorial trigger
    let replayed = false;
    ctrl.handleAction('help');
    for (const tabAction of ['help-tab-basics', 'help-tab-combat', 'help-tab-meta']) {
        ctrl.handleAction(tabAction);
        for (const playH of [960, 1280]) {
            const hs = ctrl.toViewState(model, { controlMode: 'gesture' });
            const hCmds = composeOutOfMatchUi(hs, null, playH);
            const hHits = outOfMatchHitTargets(hs, playH);
            assertValidHitsAndCommands(hCmds, hHits, `${tabAction} h=${playH}`, playH);
            assert.ok(hHits.some(h => h.id === 'replay-tutorial'));
        }
    }
    ctrl.handleAction('replay-tutorial', { onStartTutorial: () => { replayed = true; } });
    assert.equal(replayed, true);

    // Cause-specific defeat tips (must never tell guardian victims to walk empty lane)
    const guardianTip = formatDefeatTip('guardian');
    assert.ok(guardianTip.includes('镇闸巨鼠'));
    assert.equal(guardianTip.includes('空道'), false);

    // Skip tutorial path works cleanly
    const svc2 = new MetaProgressService(createMemoryStorageAdapter());
    const ctrl2 = new OutOfMatchController(svc2);
    const m2 = new ZombieGateModel();
    ctrl2.startTutorialRun(m2);
    ctrl2.skipTutorialRun(m2);
    assert.equal(m2.tutorialMode, false);
    assert.equal(svc2.getState().tutorial.completed, true);
    assert.equal(svc2.getState().tutorial.skipped, true);
    assert.equal(svc2.getState().rice, 0);
    assert.equal(ctrl2.page, 'lobby');

    // First-time blessing offer sanity
    assert.equal(rollBlessingOffer(svc.getState()).length, 3);
});
