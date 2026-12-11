const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ZombieGateModel, composeZombieGate, enemy, gate } = require('./helpers.cjs');

test('AdService enforces daily global/slot RV caps, supports WeChat SDK mocks, safe CustomAd, compliant share, and telemetry', async () => {
    const {
        AdService, AD_GLOBAL_DAILY_RV_CAP, AD_SLOT_DAILY_CAPS,
    } = require('../assets/scripts/platform/AdService.ts');
    const { createMemoryStorageAdapter } = require('../assets/scripts/meta/MetaProgressService.ts');

    let fakeNow = Date.UTC(2026, 11, 9, 4, 0, 0);
    const mem = createMemoryStorageAdapter();
    // Unconfigured adUnitId disables RV cleanly without exposing dev strings or consuming quota
    const unconfiguredAds = new AdService({
        storage: createMemoryStorageAdapter(),
        nowFn: () => (fakeNow += 1000),
    });
    assert.equal(unconfiguredAds.hasRewardedAdUnit(), false);
    assert.equal(unconfiguredAds.isRewardedVideoAvailable(), false);
    for (const slot of ['revive', 'result_double', 'blessing_all', 'weapon_trial']) {
        const chk = unconfiguredAds.canShowRewarded(slot);
        assert.equal(chk.ok, false);
        assert.equal(chk.unconfigured, true);
    }
    const uncfgNonWx = await unconfiguredAds.showRewardedVideo('revive');
    assert.equal(uncfgNonWx.rewarded, false);
    assert.equal(uncfgNonWx.unconfigured, true);
    assert.equal(/AdService|adUnitId/i.test(uncfgNonWx.reason), false);
    assert.equal(unconfiguredAds.getRemainingForSlot('revive').slotRemaining, 3);

    const ads = new AdService({
        storage: mem,
        adUnits: { rewardedVideo: 'adunit-test-sim' },
        nowFn: () => {
            fakeNow += 1000;
            return fakeNow;
        },
    });
    assert.equal(ads.hasRewardedAdUnit(), true);
    assert.equal(ads.isRewardedVideoAvailable(), true);

    // Per-slot cap check: blessing_all allows 2/day
    assert.equal(AD_SLOT_DAILY_CAPS.blessing_all, 2);
    const r1 = await ads.showRewardedVideo('blessing_all');
    assert.equal(r1.rewarded, true);
    assert.equal(r1.remainingSlot, 1);
    const r2 = await ads.showRewardedVideo('blessing_all');
    assert.equal(r2.rewarded, true);
    assert.equal(r2.remainingSlot, 0);
    const r3 = await ads.showRewardedVideo('blessing_all');
    assert.equal(r3.rewarded, false);
    assert.equal(r3.capReached, true);

    // Cancelled RV does not consume daily quota
    ads.setPreviewAdHandler(() => false);
    const cancelled = await ads.showRewardedVideo('revive');
    assert.equal(cancelled.rewarded, false);
    assert.equal(cancelled.cancelled, true);
    assert.equal(ads.getRemainingForSlot('revive').slotRemaining, 3);

    // Global daily RV cap (8/day) stops further rewards across all slots
    ads.setPreviewAdHandler(() => true);
    for (let i = 0; i < 3; i++) assert.equal((await ads.showRewardedVideo('revive')).rewarded, true);
    for (let i = 0; i < 3; i++) assert.equal((await ads.showRewardedVideo('result_double')).rewarded, true);
    assert.equal(ads.getRemainingForSlot('weapon_trial').totalRemaining, AD_GLOBAL_DAILY_RV_CAP - 8);
    const capped = await ads.showRewardedVideo('weapon_trial');
    assert.equal(capped.rewarded, false);
    assert.equal(capped.capReached, true);

    // Persistence across reloads on same calendar day
    const reloaded = new AdService({ storage: mem, adUnits: { rewardedVideo: 'adunit-test-sim' }, nowFn: () => fakeNow });
    assert.equal(reloaded.getRemainingForSlot('revive').totalRemaining, 0);

    // Next calendar day resets all RV caps cleanly
    fakeNow += 24 * 3600 * 1000;
    assert.equal(reloaded.getRemainingForSlot('revive').slotRemaining, 3);
    assert.equal(reloaded.getRemainingForSlot('revive').totalRemaining, AD_GLOBAL_DAILY_RV_CAP);

    // WeChat SDK integration mock: unconfigured adUnitId refuses in WeChat, configured adUnitId validates isEnded
    const prevWx = globalThis.wx;
    const wxCalls = { shareMenu: 0, shareSent: null, customShown: 0, customHidden: 0, events: [] };
    let closeCb = null;
    let nextIsEnded = true;
    globalThis.wx = {
        getLaunchOptionsSync: () => ({
            scene: 1089,
            query: { mode: 'daily', seedDate: '2026-12-10', challengerScore: '888' },
        }),
        getWindowInfo: () => ({ windowWidth: 390, windowHeight: 844 }),
        showShareMenu: () => { wxCalls.shareMenu += 1; },
        onShareAppMessage: () => {},
        shareAppMessage: (opts) => { wxCalls.shareSent = opts; },
        reportEvent: (id, data) => { wxCalls.events.push({ id, data }); },
        createRewardedVideoAd: () => ({
            load: () => Promise.resolve(),
            show: () => {
                queueMicrotask(() => closeCb && closeCb({ isEnded: nextIsEnded }));
                return Promise.resolve();
            },
            onClose: (cb) => { closeCb = cb; },
            offClose: () => { closeCb = null; },
            onError: () => {},
            offError: () => {},
        }),
        createCustomAd: () => ({
            show: () => { wxCalls.customShown += 1; return Promise.resolve(); },
            hide: () => { wxCalls.customHidden += 1; return Promise.resolve(); },
            destroy: () => {},
            onError: () => {},
        }),
    };
    try {
        const wxAds = new AdService({ storage: createMemoryStorageAdapter(), nowFn: () => (fakeNow += 1000) });
        wxAds.initWechatLifecycle();
        const launch = wxAds.getLaunchContext();
        assert.equal(launch.fromSidebarRevisit, true);
        assert.equal(launch.challengerDailyDate, '2026-12-10');
        assert.equal(launch.challengerScore, 888);
        assert.equal(wxCalls.shareMenu, 1);

        // Unconfigured adUnitId fails gracefully in WeChat without faking reward
        assert.equal(wxAds.isRewardedVideoAvailable(), false);
        assert.equal(wxAds.canShowRewarded('revive').ok, false);
        const uncfg = await wxAds.showRewardedVideo('revive');
        assert.equal(uncfg.rewarded, false);
        assert.equal(uncfg.unconfigured, true);

        // Configured adUnitId checks isEnded strictly
        wxAds.setAdUnitIds({ rewardedVideo: 'adunit-rv-test', customLobby: 'adunit-custom-lobby' });
        assert.equal(wxAds.isRewardedVideoAvailable(), true);
        assert.equal(wxAds.canShowRewarded('revive').ok, true);
        nextIsEnded = false;
        const earlyClose = await wxAds.showRewardedVideo('revive');
        assert.equal(earlyClose.rewarded, false);
        assert.equal(earlyClose.cancelled, true);

        nextIsEnded = true;
        const fullWatch = await wxAds.showRewardedVideo('revive');
        assert.equal(fullWatch.rewarded, true);

        // Safe-edge CustomAd shows on lobby and hides when switched to hidden
        wxAds.syncCustomAd('lobby');
        assert.equal(wxCalls.customShown, 1);
        wxAds.syncCustomAd('hidden');
        assert.equal(wxCalls.customHidden, 1);

        // Compliant share card avoids AI trademarks and reports event
        const shareRes = wxAds.shareBattleReport({ mode: 'daily', stage: 3, score: 912, peakUnits: 24, won: true, dateKey: '2026-12-10' });
        assert.equal(shareRes.shared, true);
        assert.ok(wxCalls.shareSent && wxCalls.shareSent.query.includes('challengerScore=912'));
        assert.equal(/deepseek|chatgpt|claude|gemini|grok/i.test(shareRes.title), false);
        assert.ok(wxCalls.events.some(e => e.id === 'ad_reward_granted'));
        assert.ok(wxCalls.events.some(e => e.id === 'share_challenge_card'));
        wxAds.destroy();
    } finally {
        if (prevWx === undefined) delete globalThis.wx;
        else globalThis.wx = prevWx;
    }
});

test('economy seals Stage-1 infinite VISA farming with near-frontier + daily 3-core cap and unseals fair Daily Challenge', () => {
    const {
        createDefaultMetaSave, settleMetaRun, buildRunConfigFromMeta, getDailyChallengeSpec,
        canStartDailyChallenge, claimMetaSidebarBonus, DAILY_REPEAT_VISA_CAP, DAILY_FREE_ATTEMPTS,
        DAILY_CLEAR_REWARD_RICE, DAILY_CLEAR_REWARD_VISA, SIDEBAR_DAILY_RICE_BONUS,
    } = require('../assets/scripts/meta/index.ts');

    const day1Ms = new Date(2026, 11, 9, 10, 0, 0).getTime();
    const day2Ms = new Date(2026, 11, 10, 10, 0, 0).getTime();

    // 1. Progress player to Stage 5 cleared via first-clears (never capped)
    let save = createDefaultMetaSave();
    for (let stage = 1; stage <= 5; stage++) {
        const res = settleMetaRun(save, {
            won: true, stage, score: 400, kills: 30, peakUnits: 14, elapsed: 70,
            affixes: [], blessingId: null, nowMs: day1Ms,
        });
        assert.ok(res.settlement.visaFromClear >= 2, `first clear stage ${stage} must grant full VISA`);
        save = res.nextSave;
    }
    assert.equal(save.highestClearedStage, 5);

    // 2. Farming Stage 1 without affixes yields 0 repeat VISA (still earns rice)
    const farmS1 = settleMetaRun(save, {
        won: true, stage: 1, score: 350, kills: 24, peakUnits: 10, elapsed: 64,
        affixes: [], blessingId: null, nowMs: day1Ms,
    });
    assert.equal(farmS1.settlement.visaFromClear, 0);
    assert.equal(farmS1.settlement.repeatVisaCappedReason, 'stage_too_low');
    assert.ok(farmS1.settlement.riceEarned > 0);

    // 3. Re-clearing near-frontier stage (Stage 4 or Stage 1 with affix) caps at 3 repeat VISA/day
    save = farmS1.nextSave;
    let totalRepeat = 0;
    for (let i = 0; i < 5; i++) {
        const res = settleMetaRun(save, {
            won: true, stage: 4, score: 500, kills: 35, peakUnits: 16, elapsed: 80,
            affixes: [], blessingId: null, nowMs: day1Ms,
        });
        totalRepeat += res.settlement.visaFromClear;
        save = res.nextSave;
        if (i >= 3) {
            assert.equal(res.settlement.visaFromClear, 0);
            assert.equal(res.settlement.repeatVisaCappedReason, 'daily_cap');
        }
    }
    assert.equal(totalRepeat, DAILY_REPEAT_VISA_CAP);

    // Next calendar day resets daily repeat quota
    const nextDayRepeat = settleMetaRun(save, {
        won: true, stage: 4, score: 500, kills: 35, peakUnits: 16, elapsed: 80,
        affixes: [], blessingId: null, nowMs: day2Ms,
    });
    assert.ok(nextDayRepeat.settlement.visaFromClear >= 1);

    // 4. Daily Challenge: identical full-server daily map across different players & fair-play isolation
    const freshA = createDefaultMetaSave();
    const vetB = { ...save, selectedStage: 6, activeAffixes: ['dense_swarm', 'harsh_gates'] };
    const cfgA = buildRunConfigFromMeta(freshA, null, day1Ms, {
        isDailyChallenge: true,
        extraBlessingIds: ['heavy_caliber', 'overclock_gun'],
        trialWeaponId: 'dajieguo',
        allowRevive: true,
    });
    const cfgB = buildRunConfigFromMeta(vetB, null, day1Ms, { isDailyChallenge: true });
    assert.equal(cfgA.isDailyChallenge, true);
    assert.equal(cfgA.stage, cfgB.stage);
    assert.equal(cfgA.runMods.enemySeed, cfgB.runMods.enemySeed);
    assert.equal(cfgA.runMods.gateSeed, cfgB.runMods.gateSeed);
    assert.equal(cfgA.runMods.allowRevive, false, 'daily challenge must disable revive');
    assert.equal(cfgA.trialWeaponId, null, 'daily challenge must disable trial weapon');
    assert.equal(cfgA.blessingIds.length, 0, 'daily challenge must ignore extra all-blessings');

    // First daily clear awards +180 rice and +2 VISA cores without unlocking mainline next stage
    let dailySave = createDefaultMetaSave();
    assert.equal(canStartDailyChallenge(dailySave, day1Ms).ok, true);
    const dWin1 = settleMetaRun(dailySave, {
        won: true, stage: cfgA.stage, score: 777, kills: 40, peakUnits: 18, elapsed: 76,
        affixes: [getDailyChallengeSpec(dailySave, day1Ms).weekdayAffixId],
        blessingId: null, isDailyChallenge: true, nowMs: day1Ms,
    });
    assert.equal(dWin1.settlement.dailyClearBonusRice, DAILY_CLEAR_REWARD_RICE);
    assert.equal(dWin1.settlement.dailyClearBonusVisa, DAILY_CLEAR_REWARD_VISA);
    assert.equal(dWin1.settlement.unlockedNextStage, null);
    assert.equal(dWin1.nextSave.highestClearedStage, 0);
    assert.equal(dWin1.nextSave.dailyState.dailyBestScore, 777);

    // 2nd daily run uses up the 2 free daily attempts and does not re-award daily first-clear bonus
    const dWin2 = settleMetaRun(dWin1.nextSave, {
        won: true, stage: cfgA.stage, score: 850, kills: 42, peakUnits: 19, elapsed: 76,
        affixes: [getDailyChallengeSpec(dailySave, day1Ms).weekdayAffixId],
        blessingId: null, isDailyChallenge: true, nowMs: day1Ms,
    });
    assert.equal(dWin2.settlement.dailyClearBonusVisa, 0);
    assert.equal(dWin2.nextSave.dailyState.dailyRunsUsed, DAILY_FREE_ATTEMPTS);
    assert.equal(canStartDailyChallenge(dWin2.nextSave, day1Ms).ok, false);
    assert.equal(canStartDailyChallenge(dWin2.nextSave, day2Ms).ok, true);

    // 5. Sidebar revisit daily airdrop (+120 rice once per day)
    const sb1 = claimMetaSidebarBonus(dailySave, day1Ms);
    assert.equal(sb1.ok, true);
    assert.equal(sb1.save.rice, SIDEBAR_DAILY_RICE_BONUS);
    assert.equal(claimMetaSidebarBonus(sb1.save, day1Ms).ok, false);
    assert.equal(claimMetaSidebarBonus(sb1.save, day2Ms).ok, true);
});

test('in-run near-death revive triggers only on mainline >=20s, restores squad with 3.2s shield, clears threats, and renders cleanly', () => {
    const {
        reviveWatchHit, reviveDeclineHit, setPlayHeight,
    } = require('../assets/scripts/ui/combat/ZombieGatePresentation.ts');

    // Early death (< 20s) goes straight to lost even when allowRevive=true
    const earlyM = new ZombieGateModel();
    earlyM.start(2, { skipIntro: true, runMods: { allowRevive: true, initialUnits: 2 } });
    earlyM.elapsed = 10;
    earlyM.enemies = [enemy({ lane: earlyM.playerCol, y: earlyM.playerY + 0.1, hp: 50, maxHp: 50, touchCost: 10 })];
    earlyM.tick(0.05);
    assert.equal(earlyM.revivePromptActive, false);
    assert.equal(earlyM.phase, 'lost');

    // Death at >= 20s triggers revive prompt (frozen in playing phase), renders overlay cleanly
    const m = new ZombieGateModel();
    m.start(2, { skipIntro: true, runMods: { allowRevive: true, initialUnits: 2 } });
    m.elapsed = 26;
    m.playerY = 40;
    m.gates = [gate({ row: 40.05, lane: m.playerCol, kind: 'sub', value: 10 })];
    m.enemies = [
        enemy({ id: 101, lane: 0, y: 42.0, hp: 10, maxHp: 10 }),
        enemy({ id: 102, lane: 2, y: 55.0, hp: 10, maxHp: 10 }),
    ];
    m.tick(0.15);
    assert.equal(m.phase, 'playing');
    assert.equal(m.revivePromptActive, true);
    assert.equal(m.unitCount, 0);

    // Tick while revive prompt is active keeps world frozen
    const frozenElapsed = m.elapsed;
    m.tick(0.5);
    assert.equal(m.elapsed, frozenElapsed);

    // Presentation overlay emits unique command IDs & non-overlapping watch/decline hitboxes across heights
    for (const playH of [960, 1280, 1520]) {
        setPlayHeight(playH);
        const cmds = composeZombieGate(m, { x: 360, y: playH * 0.5 });
        assert.equal(new Set(cmds.map(c => c.id)).size, cmds.length, `duplicate ids in revive overlay h=${playH}`);
        assert.ok(cmds.some(c => c.id === 'reviveTitle'));
        const wBox = reviveWatchHit(playH);
        const dBox = reviveDeclineHit(playH);
        assert.ok(wBox.y1 < dBox.y0, `revive watch/decline should not overlap at h=${playH}`);
    }
    setPlayHeight(1280);

    // Accept revive -> restores >=8 units, >=3.2s shield, clears close enemy (42.0) while keeping distant enemy (55.0)
    assert.equal(m.acceptRevive(), true);
    assert.equal(m.revivePromptActive, false);
    assert.equal(m.reviveUsed, true);
    assert.ok(m.unitCount >= 8);
    assert.ok(m.shieldTimer >= 3.2);
    assert.equal(m.enemies.length, 1);
    assert.equal(m.enemies[0].y, 55.0);

    // Second death in same run cannot revive again
    m.shieldTimer = 0;
    m.hitGraceTimer = 0;
    m.unitCount = 1;
    m.enemies = [enemy({ lane: m.playerCol, y: m.playerY + 0.1, hp: 99, maxHp: 99, touchCost: 10 })];
    m.tick(0.05);
    assert.equal(m.revivePromptActive, false);
    assert.equal(m.phase, 'lost');

    // Decline revive transitions cleanly to lost
    const decM = new ZombieGateModel();
    decM.start(2, { skipIntro: true, runMods: { allowRevive: true, initialUnits: 1 } });
    decM.elapsed = 25;
    decM.enemies = [enemy({ lane: decM.playerCol, y: decM.playerY + 0.1, hp: 50, maxHp: 50, touchCost: 5 })];
    decM.tick(0.05);
    assert.equal(decM.revivePromptActive, true);
    assert.equal(decM.declineRevive(), true);
    assert.equal(decM.phase, 'lost');
});

test('OutOfMatchController wires all 3 out-of-match RV slots (all-blessings, LV.5 weapon trial, double-rice / charge-fill) + daily challenge', async () => {
    const { MetaProgressService, createMemoryStorageAdapter } = require('../assets/scripts/meta/MetaProgressService.ts');
    const { OutOfMatchController } = require('../assets/scripts/ui/out/OutOfMatchController.ts');
    const { AdService } = require('../assets/scripts/platform/AdService.ts');
    const { getArmoryDef } = require('../assets/scripts/meta/index.ts');

    let fakeNow = Date.UTC(2026, 11, 9, 8, 0, 0);
    const meta = new MetaProgressService(createMemoryStorageAdapter());
    const ctrl = new OutOfMatchController(meta);
    const ads = new AdService({
        storage: createMemoryStorageAdapter(),
        adUnits: { rewardedVideo: 'adunit-ctrl-test' },
        nowFn: () => (fakeNow += 1000),
    });
    const model = new ZombieGateModel();

    const pendingAds = [];
    const hooks = {
        onStartRun: (blessingId, extraBlessingIds) => {
            ctrl.startRun(model, blessingId, { extraBlessingIds, allowRevive: true });
        },
        onStartDailyChallenge: () => {
            ctrl.startRun(model, null, { isDailyChallenge: true, allowRevive: false });
        },
        onRequestRewardedAd: (slot, onRewarded) => {
            pendingAds.push(ads.showRewardedVideo(slot).then((res) => { if (res.rewarded) onRewarded(); }));
        },
    };

    // 1. Locked weapon LV.5 full-tier trial via RV
    ctrl.previewWeaponId = 'dajieguo';
    ctrl.handleAction('ad-weapon-trial', hooks);
    await Promise.all(pendingAds.splice(0));
    assert.equal(ctrl.trialWeaponId, 'dajieguo');

    // 2. Pre-run all-3 blessings via RV consumes armed trial weapon for that single run
    ctrl.handleAction('start-flow', hooks);
    assert.equal(ctrl.page, 'blessing');
    assert.equal(ctrl.blessingOffer.length, 3);
    ctrl.handleAction('ad-blessing-all', hooks);
    await Promise.all(pendingAds.splice(0));
    assert.equal(ctrl.trialWeaponId, null, 'trial weapon should be consumed once run starts');
    assert.equal(model.weaponId, 'dajieguo');
    assert.ok(model.weaponName.includes('满阶试用'));
    assert.equal(meta.getState().unlockedWeapons.includes('dajieguo'), false, 'trial must not permanently unlock weapon');
    assert.equal(ctrl.activeRunContext.extraBlessingIds.length, 2);
    assert.equal(model.reviveAllowed, true);
    assert.equal(getArmoryDef('dajieguo').id, 'dajieguo');

    // 3. Finish run -> post-run double rice via RV works once and blocks duplicate claim
    model.phase = 'won';
    model.score = 450;
    model.kills = 28;
    model.peakUnits = 15;
    model.elapsed = 64;
    const { settlement } = ctrl.recordRunResult(model);
    assert.ok(settlement && settlement.riceEarned > 0);
    const riceBeforeDouble = meta.getState().rice;
    const expectedAdd = settlement.riceEarned + settlement.riceFromAchievements;
    ctrl.handleAction('ad-result-double-rice', hooks);
    await Promise.all(pendingAds.splice(0));
    assert.equal(ctrl.resultAdClaimed, true);
    assert.equal(meta.getState().rice, riceBeforeDouble + expectedAdd);

    // Duplicate click is ignored
    ctrl.handleAction('ad-result-double-rice', hooks);
    await Promise.all(pendingAds.splice(0));
    assert.equal(meta.getState().rice, riceBeforeDouble + expectedAdd);

    // 4. Defeat at 2/3 VISA charge -> fill-charge RV immediately awards +1 VISA core
    meta.getState().visaCharge = 2;
    ctrl.resultAdClaimed = false;
    const visaBefore = meta.getState().visaCores;
    ctrl.handleAction('ad-result-fill-charge', hooks);
    await Promise.all(pendingAds.splice(0));
    assert.equal(ctrl.resultAdClaimed, true);
    assert.equal(meta.getState().visaCharge, 0);
    assert.equal(meta.getState().visaCores, visaBefore + 1);

    // 5. Daily Challenge start via controller enforces fair-play mode
    ctrl.handleAction('start-daily-challenge', hooks);
    assert.equal(model.isDailyChallenge, true);
    assert.equal(model.reviveAllowed, false);
});

test('unconfigured adUnitId hides all rewarded video UI buttons and disables revive cleanly, then re-enables when configured', () => {
    const { AdService } = require('../assets/scripts/platform/AdService.ts');
    const { createMemoryStorageAdapter } = require('../assets/scripts/meta/MetaProgressService.ts');
    const { createDefaultMetaSave, rollBlessingOffer } = require('../assets/scripts/meta/index.ts');
    const { composeOutOfMatchUi, outOfMatchHitTargets } = require('../assets/scripts/ui/out/OutOfMatchUi.ts');

    const ads = new AdService({ storage: createMemoryStorageAdapter() });
    assert.equal(ads.isRewardedVideoAvailable(), false);
    assert.equal(ads.canShowRewarded('revive').ok, false);

    // 1. In-run revive is skipped when adUnitId is empty
    const m = new ZombieGateModel();
    m.start(2, { skipIntro: true, runMods: { allowRevive: ads.canShowRewarded('revive').ok, initialUnits: 2 } });
    m.elapsed = 26;
    m.enemies = [enemy({ lane: m.playerCol, y: m.playerY + 0.1, hp: 50, maxHp: 50, touchCost: 10 })];
    m.tick(0.05);
    assert.equal(m.revivePromptActive, false);
    assert.equal(m.phase, 'lost');

    // 2. All out-of-match pages hide ad-* buttons & video copy with clean non-overlapping layout
    const meta = createDefaultMetaSave();
    const offer = rollBlessingOffer(meta);
    const pages = [
        { page: 'blessing', blessingOffer: offer },
        { page: 'weapon-detail', previewWeaponId: 'dajieguo' },
        {
            page: 'results',
            result: 'won',
            score: 300,
            kills: 20,
            peakUnits: 12,
            elapsed: 64,
            lastSettlement: {
                won: true, stage: 1, stageName: '第1关', blessingName: '无祝福',
                riceBase: 120, riceBonus: 30, riceEarned: 150, visaFromClear: 2,
                visaFromAffixAndBlessing: 0, visaFromCharge: 0, visaFromAchievements: 0,
                visaEarned: 2, riceFromAchievements: 0, chargeBefore: 0, chargeAfter: 0,
                chargeTriggered: false, newAchievements: [], unlockedNextStage: 2,
            },
        },
        {
            page: 'results',
            result: 'lost',
            score: 90,
            kills: 6,
            peakUnits: 5,
            elapsed: 26,
            meta: { ...meta, visaCharge: 2 },
            lastSettlement: {
                won: false, stage: 1, stageName: '第1关', blessingName: '无祝福',
                riceBase: 40, riceBonus: 10, riceEarned: 50, visaFromClear: 0,
                visaFromAffixAndBlessing: 0, visaFromCharge: 0, visaFromAchievements: 0,
                visaEarned: 0, riceFromAchievements: 0, chargeBefore: 1, chargeAfter: 2,
                chargeTriggered: false, newAchievements: [], unlockedNextStage: null,
            },
        },
    ];

    for (const playH of [960, 1280, 1520]) {
        for (const p of pages) {
            const state = { meta, rewardedAdsEnabled: ads.isRewardedVideoAvailable(), ...p };
            const cmds = composeOutOfMatchUi(state, null, playH);
            const hits = outOfMatchHitTargets(state, playH);
            assert.equal(new Set(cmds.map(c => c.id)).size, cmds.length, `duplicate ids on ${p.page} h=${playH}`);
            assert.equal(hits.some(h => h.id.startsWith('ad-')), false, `expected zero ad hits on ${p.page} h=${playH}`);
            assert.equal(
                cmds.some(c => typeof c.text === 'string' && c.text.includes('看视频')),
                false,
                `expected zero 看视频 labels on ${p.page} h=${playH}`,
            );
            for (let i = 0; i < hits.length; i++) {
                for (let j = i + 1; j < hits.length; j++) {
                    const a = hits[i];
                    const b = hits[j];
                    const overlap = a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
                    assert.equal(overlap, false, `overlap ${a.id} vs ${b.id} on ${p.page} h=${playH}`);
                }
            }
            if (p.page === 'blessing') {
                assert.ok(hits.some(h => h.id === 'reroll-blessing'));
            } else if (p.page === 'weapon-detail') {
                assert.ok(hits.some(h => h.id === 'weapon-primary'));
            } else if (p.page === 'results') {
                assert.ok(cmds.some(c => c.id === 'res-goal-txt' && String(c.text).includes('下一步建议')));
            }
        }
    }

    // 3. Filling adUnitId automatically restores all RV buttons & revive availability
    ads.setAdUnitIds({ rewardedVideo: 'adunit-live-123' });
    assert.equal(ads.isRewardedVideoAvailable(), true);
    assert.equal(ads.canShowRewarded('revive').ok, true);
    for (const p of pages) {
        const state = { meta, rewardedAdsEnabled: ads.isRewardedVideoAvailable(), ...p };
        const hits = outOfMatchHitTargets(state, 1280);
        assert.equal(hits.some(h => h.id.startsWith('ad-')), true, `expected ad button restored on ${p.page}`);
    }
});
