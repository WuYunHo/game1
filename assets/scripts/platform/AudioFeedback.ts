import type { CombatSfxEvent, CombatSfxType } from '../core/ZombieGateModel';

const MUTE_KEY = 'deepsea_sfx_muted';

type AudioParamLike = {
    value: number;
    setValueAtTime(value: number, startTime: number): void;
    exponentialRampToValueAtTime?(value: number, endTime: number): void;
    linearRampToValueAtTime?(value: number, endTime: number): void;
};

type GainNodeLike = {
    gain: AudioParamLike;
    connect(dest: unknown): void;
};

type OscNodeLike = {
    type: string;
    frequency: AudioParamLike;
    connect(dest: unknown): void;
    start(when?: number): void;
    stop(when?: number): void;
};

type BufferSourceLike = {
    buffer: unknown;
    connect(dest: unknown): void;
    start(when?: number): void;
    stop(when?: number): void;
};

type BiquadFilterLike = {
    type: string;
    frequency: AudioParamLike;
    connect(dest: unknown): void;
};

type AudioContextLike = {
    state?: string;
    currentTime: number;
    sampleRate: number;
    destination: unknown;
    resume?: () => Promise<void> | void;
    createOscillator(): OscNodeLike;
    createGain(): GainNodeLike;
    createBuffer?(channels: number, length: number, sampleRate: number): { getChannelData(ch: number): Float32Array };
    createBufferSource?(): BufferSourceLike;
    createBiquadFilter?(): BiquadFilterLike;
};

type WxLike = {
    createWebAudioContext?: () => AudioContextLike;
    vibrateShort?: (opts: { type?: 'heavy' | 'medium' | 'light' }) => void;
    getStorageSync?: (key: string) => unknown;
    setStorageSync?: (key: string, val: unknown) => void;
};

/**
 * Engine-independent real-time WebAudio SFX synthesizer + WeChat haptics bridge.
 * Works identically in browser Canvas preview, Cocos Creator, and WeChat Mini Game,
 * and safely no-ops in headless Node tests.
 */
export class AudioFeedback {
    private ctx: AudioContextLike | null = null;
    private master: GainNodeLike | null = null;
    private noiseBuffer: unknown = null;
    private muted = false;
    private lastPlayedAt = new Map<CombatSfxType, number>();
    private lastVibrateAt = 0;

    constructor() {
        this.muted = this.readMuted();
    }

    isMuted(): boolean {
        return this.muted;
    }

    setMuted(muted: boolean) {
        this.muted = Boolean(muted);
        if (this.master && this.ctx) {
            this.master.gain.setValueAtTime(this.muted ? 0 : 0.28, this.ctx.currentTime);
        }
        this.writeMuted(this.muted);
    }

    unlock() {
        const ctx = this.ensureContext();
        if (!ctx) return;
        if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
            try {
                const res = ctx.resume();
                if (res && typeof (res as Promise<void>).catch === 'function') {
                    (res as Promise<void>).catch(() => { /* ignore autoplay lock */ });
                }
            } catch { /* ignore */ }
        }
    }

    playUiClick() {
        if (this.muted) return;
        const ctx = this.ensureContext();
        if (!ctx) return;
        const t = ctx.currentTime;
        this.tone(ctx, 'triangle', 740, 520, t, 0.045, 0.14);
    }

    playUiError() {
        if (this.muted) return;
        const ctx = this.ensureContext();
        if (!ctx) return;
        const t = ctx.currentTime;
        this.tone(ctx, 'sawtooth', 240, 170, t, 0.075, 0.16);
        this.tone(ctx, 'sawtooth', 190, 130, t + 0.07, 0.11, 0.18);
    }

    /** Exaggerated, celebratory hero level-up fanfare with sub punch, rising arpeggio, and star chimes. */
    playHeroUpgrade(newLevel = 2, isMax = false) {
        this.vibrate(isMax ? 'heavy' : 'medium');
        if (this.muted) return;
        const ctx = this.ensureContext();
        if (!ctx) return;
        const t = ctx.currentTime;
        const pitchScale = Math.pow(2, Math.max(0, Math.min(5, newLevel - 2)) / 24);

        // 1. Sub-bass power impact + airy upward shimmer whoosh
        this.tone(ctx, 'sine', 165, 48, t, 0.26, 0.36);
        this.tone(ctx, 'triangle', 260 * pitchScale, 520 * pitchScale, t, 0.16, 0.22);
        this.sweepNoise(ctx, t, 0.24, 0.14, 700, 4200);

        // 2. Heroic rapid ascending major-9th arpeggio
        const arp = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
        for (let i = 0; i < arp.length; i++) {
            const hz = arp[i] * pitchScale;
            const at = t + 0.03 + i * 0.052;
            this.tone(ctx, 'triangle', hz, hz * 1.01, at, 0.18, 0.26);
            this.tone(ctx, 'sine', hz * 2, hz * 2.02, at + 0.01, 0.14, 0.14);
        }

        // 3. Radiant sustained climax chord + cascading star bells
        const chordAt = t + 0.34;
        const chord = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        for (let i = 0; i < chord.length; i++) {
            const hz = chord[i] * pitchScale;
            this.tone(ctx, i % 2 === 0 ? 'triangle' : 'sine', hz, hz * 1.005, chordAt, isMax ? 0.56 : 0.42, 0.20);
        }
        const sparkles = [1567.98, 2093.0, 2637.02, 3135.96];
        for (let i = 0; i < sparkles.length; i++) {
            const hz = sparkles[i] * pitchScale;
            this.tone(ctx, 'sine', hz, hz * 1.015, chordAt + 0.04 + i * 0.055, 0.22, 0.15);
        }
        if (isMax) {
            this.tone(ctx, 'sine', 190, 52, chordAt, 0.30, 0.34);
            this.sweepNoise(ctx, chordAt, 0.28, 0.16, 1400, 5400);
            this.tone(ctx, 'triangle', 2093.0 * pitchScale, 2349.32 * pitchScale, chordAt + 0.14, 0.38, 0.22);
        }
    }

    /** Exaggerated cyber-forge weapon enhancement SFX: metallic anvil strike, plasma charge, and harmonic lock. */
    playWeaponUpgrade(newLevel = 2, isMax = false) {
        this.vibrate(isMax ? 'heavy' : 'medium');
        if (this.muted) return;
        const ctx = this.ensureContext();
        if (!ctx) return;
        const t = ctx.currentTime;
        const pitchScale = Math.pow(2, Math.max(0, Math.min(5, newLevel - 2)) / 24);

        // 1. Heavy metallic forge anvil hit + bright spark crackle
        this.tone(ctx, 'sine', 195, 52, t, 0.24, 0.38);
        this.tone(ctx, 'square', 1180 * pitchScale, 1140 * pitchScale, t, 0.09, 0.16);
        this.tone(ctx, 'triangle', 1775 * pitchScale, 1740 * pitchScale, t + 0.005, 0.14, 0.20);
        this.tone(ctx, 'sine', 2960 * pitchScale, 2880 * pitchScale, t + 0.008, 0.18, 0.14);
        this.sweepNoise(ctx, t, 0.14, 0.22, 3600, 900);

        // 2. Cyber plasma charge-up sweep + power fifths climb
        this.tone(ctx, 'sawtooth', 260 * pitchScale, 1040 * pitchScale, t + 0.05, 0.24, 0.16);
        const climb = [440, 587.33, 880, 1174.66, 1760];
        for (let i = 0; i < climb.length; i++) {
            const hz = climb[i] * pitchScale;
            const at = t + 0.06 + i * 0.052;
            this.tone(ctx, 'sawtooth', hz * 0.5, hz * 0.505, at, 0.13, 0.11);
            this.tone(ctx, 'triangle', hz, hz * 1.01, at, 0.18, 0.24);
        }

        // 3. Overcharged harmonic lock-in chord + laser shimmer
        const lockAt = t + 0.33;
        this.tone(ctx, 'sine', 150, 44, lockAt, 0.26, 0.32);
        this.sweepNoise(ctx, lockAt, 0.22, 0.15, 1200, 5000);
        const chord = [587.33, 880, 1174.66, 1479.98, 1760];
        for (let i = 0; i < chord.length; i++) {
            const hz = chord[i] * pitchScale;
            this.tone(ctx, i === 0 ? 'sawtooth' : 'triangle', hz, hz * 1.006, lockAt, isMax ? 0.54 : 0.40, i === 0 ? 0.13 : 0.20);
        }
        for (let i = 0; i < 4; i++) {
            const hz = (1760 + i * 440) * pitchScale;
            this.tone(ctx, 'sine', hz, hz * 1.02, lockAt + 0.03 + i * 0.05, 0.20, 0.14);
        }
    }

    /** Weapon vault unlock celebration SFX. */
    playWeaponUnlock() {
        this.vibrate('heavy');
        if (this.muted) return;
        const ctx = this.ensureContext();
        if (!ctx) return;
        const t = ctx.currentTime;
        this.tone(ctx, 'sine', 180, 54, t, 0.26, 0.36);
        this.sweepNoise(ctx, t, 0.24, 0.18, 900, 4600);
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
        for (let i = 0; i < notes.length; i++) {
            const at = t + 0.04 + i * 0.06;
            this.tone(ctx, 'triangle', notes[i], notes[i] * 1.01, at, 0.24, 0.24);
            this.tone(ctx, 'sine', notes[i] * 2, notes[i] * 2, at + 0.01, 0.18, 0.12);
        }
        this.tone(ctx, 'sine', 2093, 2093, t + 0.42, 0.45, 0.22);
    }

    /** Ultimate legendary awakening breakthrough fanfare (cosmic riser + bass drop + celestial orchestra). */
    playAwakenFanfare(kind: 'hero' | 'weapon' | 'talent' = 'hero', awakenLevel = 1) {
        this.vibrate('heavy');
        if (this.muted) return;
        const ctx = this.ensureContext();
        if (!ctx) return;
        const t = ctx.currentTime;
        const baseShift = kind === 'weapon' ? 1.06 : 1.0;
        const tierBoost = Math.pow(2, Math.min(6, Math.max(0, awakenLevel - 1)) / 36);
        const mul = baseShift * tierBoost;

        // 1. Cosmic charge-up riser (0.00s -> 0.28s)
        this.tone(ctx, 'sawtooth', 160 * mul, 680 * mul, t, 0.27, 0.18);
        this.tone(ctx, 'triangle', 240 * mul, 960 * mul, t + 0.02, 0.25, 0.22);
        this.sweepNoise(ctx, t, 0.28, 0.20, 400, 4800);

        // 2. Cataclysmic breakthrough drop (0.27s)
        const drop = t + 0.27;
        this.tone(ctx, 'sine', 155, 36, drop, 0.48, 0.42);
        this.tone(ctx, 'square', 220 * mul, 110 * mul, drop, 0.22, 0.18);
        this.sweepNoise(ctx, drop, 0.36, 0.26, 3800, 520);

        // 3. Rapid celestial 8-note ascension (0.29s -> 0.72s)
        const climb = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98, 2093.0];
        for (let i = 0; i < climb.length; i++) {
            const hz = climb[i] * mul;
            const at = drop + 0.02 + i * 0.055;
            this.tone(ctx, 'triangle', hz, hz * 1.008, at, 0.26, 0.24);
            this.tone(ctx, 'sine', hz * 1.5, hz * 1.51, at + 0.015, 0.18, 0.12);
        }

        // 4. Grand sustained major-9th finale chord + falling star chimes (0.70s -> 1.45s)
        const finale = drop + 0.42;
        this.tone(ctx, 'sine', 130.81 * mul, 130.81 * mul, finale, 0.72, 0.26);
        const choir = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
        for (let i = 0; i < choir.length; i++) {
            const hz = choir[i] * mul;
            this.tone(ctx, i % 2 === 0 ? 'triangle' : 'sine', hz, hz * 1.004, finale, 0.72, 0.19);
        }
        const stars = [2093.0, 2637.02, 3135.96, 3520.0, 4186.0];
        for (let i = 0; i < stars.length; i++) {
            const hz = stars[i] * mul;
            this.tone(ctx, 'sine', hz, hz * 1.01, finale + 0.04 + i * 0.07, 0.28, 0.13);
        }
    }

    private vibrate(strength: 'light' | 'medium' | 'heavy') {
        const now = Date.now();
        if (now - this.lastVibrateAt < 70) return;
        const wx = this.getWx();
        if (!wx?.vibrateShort) return;
        this.lastVibrateAt = now;
        try {
            wx.vibrateShort({ type: strength });
        } catch { /* ignore */ }
    }

    consume(events: readonly CombatSfxEvent[]) {
        if (!events || events.length === 0) return;
        const now = Date.now();
        let hasUnitGain = false;
        let hasUnitLoss = false;
        let hasWeaponUpgrade = false;
        for (let i = 0; i < events.length; i++) {
            const t = events[i].type;
            if (t === 'unit_gain') hasUnitGain = true;
            else if (t === 'unit_loss') hasUnitLoss = true;
            else if (t === 'weapon_upgrade') hasWeaponUpgrade = true;
        }
        for (let i = 0; i < events.length; i++) {
            const ev = events[i];
            // Avoid double-layering legacy sounds when the dedicated upgraded fanfare is in the same frame
            if (hasUnitGain && ev.type === 'gate_good') continue;
            if (hasUnitLoss && (ev.type === 'gate_bad' || ev.type === 'hurt')) continue;
            if (hasWeaponUpgrade && ev.type === 'crate_break') continue;

            const minGap = ev.type === 'shot'
                ? 50
                : ev.type === 'hit'
                    ? 45
                    : ev.type === 'lane_shift'
                        ? 55
                        : ev.type === 'gate_hit'
                            ? 60
                            : ev.type === 'kill' ? 40 : 75;
            const prev = this.lastPlayedAt.get(ev.type) ?? 0;
            if (now - prev < minGap) continue;
            this.lastPlayedAt.set(ev.type, now);

            this.triggerHaptic(ev, now);
            if (!this.muted) this.playEvent(ev);
        }
    }

    private triggerHaptic(ev: CombatSfxEvent, now: number) {
        if (now - this.lastVibrateAt < 85) return;
        const wx = this.getWx();
        if (!wx?.vibrateShort) return;
        let strength: 'light' | 'medium' | 'heavy' | null = null;
        if (
            ev.type === 'skill_wave'
            || ev.type === 'weapon_upgrade'
            || (ev.type === 'unit_gain' && (ev.intensity ?? 1) >= 3)
            || (ev.type === 'unit_loss' && (ev.intensity ?? 1) >= 3)
            || (ev.type === 'kill' && (ev.intensity ?? 1) >= 3)
        ) {
            strength = 'heavy';
        } else if (
            ev.type === 'crate_break'
            || ev.type === 'fever'
            || ev.type === 'hurt'
            || ev.type === 'unit_loss'
            || (ev.type === 'unit_gain' && (ev.intensity ?? 1) >= 2)
            || (ev.type === 'gate_good' && (ev.intensity ?? 1) >= 2)
        ) {
            strength = 'medium';
        } else if (
            ev.type === 'gate_upgrade'
            || ev.type === 'unit_gain'
            || ev.type === 'skill_focus'
            || ev.type === 'skill_shield'
            || (ev.type === 'kill' && (ev.intensity ?? 1) === 2)
        ) {
            strength = 'light';
        }
        if (!strength) return;
        this.lastVibrateAt = now;
        try {
            wx.vibrateShort({ type: strength });
        } catch { /* ignore */ }
    }

    private playEvent(ev: CombatSfxEvent) {
        const ctx = this.ensureContext();
        if (!ctx) return;
        const t = ctx.currentTime;
        const tier = ev.tier ?? 0;
        const inten = ev.intensity ?? 1;

        switch (ev.type) {
            case 'shot': {
                const pitchBoost = inten > 1 ? 1.18 : 1;
                if (tier <= 0) {
                    this.tone(ctx, 'sine', 720 * pitchBoost, 310 * pitchBoost, t, 0.055, 0.16);
                } else if (tier === 1) {
                    this.tone(ctx, 'triangle', 540 * pitchBoost, 190 * pitchBoost, t, 0.065, 0.20);
                    this.noise(ctx, t, 0.032, 0.09, 1400);
                } else {
                    this.tone(ctx, 'square', 340 * pitchBoost, 110, t, 0.085, 0.17);
                    this.noise(ctx, t, 0.048, 0.13, 950);
                }
                break;
            }
            case 'hit': {
                this.tone(ctx, 'triangle', 460, 175, t, 0.048, 0.16);
                this.noise(ctx, t, 0.026, 0.085, 1900);
                break;
            }
            case 'gate_hit': {
                const ratio = Math.max(0, Math.min(1, ev.chargeRatio ?? 0));
                const base = 440 + ratio * 440;
                this.tone(ctx, 'sine', base, base * 1.15, t, 0.045, 0.14);
                break;
            }
            case 'gate_upgrade': {
                this.tone(ctx, 'triangle', 660, 660, t, 0.07, 0.22);
                this.tone(ctx, 'triangle', 990, 990, t + 0.055, 0.11, 0.26);
                if (inten >= 2) {
                    this.tone(ctx, 'sine', 1320, 1480, t + 0.11, 0.15, 0.26);
                }
                break;
            }
            case 'gate_good': {
                this.tone(ctx, 'triangle', 523, 523, t, 0.065, 0.22);
                this.tone(ctx, 'triangle', 659, 659, t + 0.05, 0.07, 0.24);
                this.tone(ctx, 'triangle', 784, 820, t + 0.10, 0.12, 0.26);
                if (inten >= 2) {
                    this.tone(ctx, 'sine', 1046, 1175, t + 0.15, 0.18, 0.28);
                }
                break;
            }
            case 'gate_bad':
            case 'hurt': {
                this.tone(ctx, 'sawtooth', 220, 92, t, 0.15, 0.24);
                this.noise(ctx, t, 0.07, 0.12, 500);
                break;
            }
            case 'kill': {
                const comboSteps = Math.min(10, ev.combo ?? 0);
                const climb = Math.pow(2, comboSteps / 24);
                if (inten >= 3) {
                    this.tone(ctx, 'square', 220, 75, t, 0.22, 0.28);
                    this.tone(ctx, 'triangle', 587, 880, t + 0.06, 0.18, 0.24);
                    this.noise(ctx, t, 0.16, 0.22, 700);
                } else if (inten === 2) {
                    this.tone(ctx, 'square', 270, 95, t, 0.14, 0.24);
                    this.noise(ctx, t, 0.10, 0.16, 900);
                } else {
                    this.tone(ctx, 'triangle', 340 * climb, 620 * climb, t, 0.065, 0.18);
                    this.noise(ctx, t, 0.038, 0.09, 1500);
                }
                break;
            }
            case 'lane_shift': {
                this.tone(ctx, 'sine', 380, 620, t, 0.042, 0.08);
                this.sweepNoise(ctx, t, 0.04, 0.05, 1600, 3200);
                break;
            }
            case 'unit_gain': {
                const boost = inten >= 3 ? 1.12 : inten === 2 ? 1.05 : 1.0;
                this.tone(ctx, 'sine', 180, 70, t, 0.14, inten >= 2 ? 0.24 : 0.14);
                this.sweepNoise(ctx, t, 0.14, inten >= 2 ? 0.11 : 0.06, 900, 3600);
                const notes = inten >= 3
                    ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
                    : inten === 2
                        ? [523.25, 659.25, 783.99, 1046.5, 1318.5]
                        : [523.25, 659.25, 783.99, 1046.5];
                for (let i = 0; i < notes.length; i++) {
                    const hz = notes[i] * boost;
                    const at = t + i * 0.044;
                    this.tone(ctx, 'triangle', hz, hz * 1.01, at, 0.13, 0.22);
                    this.tone(ctx, 'sine', hz * 2, hz * 2.02, at + 0.008, 0.10, 0.10);
                }
                if (inten >= 2) {
                    const endAt = t + notes.length * 0.044;
                    this.tone(ctx, 'sine', 1567.98 * boost, 1760 * boost, endAt, 0.22, 0.18);
                }
                break;
            }
            case 'unit_loss': {
                const heavy = inten >= 3;
                const med = inten >= 2;
                // Sub impact + downward shatter crunch
                this.tone(ctx, 'sine', heavy ? 140 : 175, heavy ? 42 : 58, t, heavy ? 0.30 : 0.20, heavy ? 0.36 : 0.26);
                this.sweepNoise(ctx, t, heavy ? 0.22 : 0.14, heavy ? 0.24 : 0.17, 2600, 360);
                this.tone(ctx, 'sawtooth', heavy ? 310 : 340, heavy ? 110 : 155, t, heavy ? 0.24 : 0.16, 0.22);
                if (med) {
                    this.tone(ctx, 'square', 230, 88, t + 0.06, 0.18, 0.16);
                }
                if (heavy) {
                    // Extra tragic descending second step for ÷N / heavy loss
                    this.tone(ctx, 'sawtooth', 196, 74, t + 0.12, 0.26, 0.22);
                }
                break;
            }
            case 'weapon_upgrade': {
                const pitch = 1 + tier * 0.10;
                // Metallic forge impact + plasma charge + heroic evolution chord + sparkles
                this.tone(ctx, 'sine', 185, 50, t, 0.24, 0.36);
                this.tone(ctx, 'square', 1140 * pitch, 1100 * pitch, t, 0.08, 0.15);
                this.tone(ctx, 'triangle', 1720 * pitch, 1680 * pitch, t + 0.006, 0.13, 0.18);
                this.sweepNoise(ctx, t, 0.18, 0.20, 3400, 900);
                this.tone(ctx, 'sawtooth', 280 * pitch, 1120 * pitch, t + 0.04, 0.22, 0.16);
                const climb = [523.25, 783.99, 1046.5, 1318.5, 1567.98];
                for (let i = 0; i < climb.length; i++) {
                    const hz = climb[i] * pitch;
                    const at = t + 0.045 + i * 0.048;
                    this.tone(ctx, 'triangle', hz, hz * 1.01, at, 0.17, 0.24);
                    this.tone(ctx, 'sine', hz * 2, hz * 2.02, at + 0.01, 0.12, 0.11);
                }
                const finAt = t + 0.29;
                this.tone(ctx, 'sine', 1567.98 * pitch, 1567.98 * pitch, finAt, 0.34, 0.20);
                this.tone(ctx, 'sine', 2093.0 * pitch, 2349.32 * pitch, finAt + 0.05, 0.28, 0.16);
                break;
            }
            case 'crate_break': {
                this.noise(ctx, t, 0.11, 0.20, 1100);
                this.tone(ctx, 'triangle', 523, 523, t, 0.08, 0.24);
                this.tone(ctx, 'triangle', 784, 784, t + 0.06, 0.09, 0.26);
                this.tone(ctx, 'sine', 1046 + tier * 110, 1175 + tier * 110, t + 0.12, 0.18, 0.28);
                break;
            }
            case 'skill_focus': {
                this.tone(ctx, 'sawtooth', 320, 880, t, 0.18, 0.22);
                this.tone(ctx, 'sine', 880, 1175, t + 0.10, 0.14, 0.22);
                break;
            }
            case 'skill_shield': {
                this.tone(ctx, 'sine', 420, 740, t, 0.16, 0.24);
                this.tone(ctx, 'triangle', 630, 980, t + 0.05, 0.18, 0.18);
                break;
            }
            case 'skill_wave': {
                this.noise(ctx, t, 0.34, 0.26, 650);
                this.tone(ctx, 'sine', 180, 58, t, 0.32, 0.32);
                this.tone(ctx, 'triangle', 480, 960, t + 0.04, 0.20, 0.20);
                break;
            }
            case 'fever': {
                this.tone(ctx, 'triangle', 587, 587, t, 0.10, 0.24);
                this.tone(ctx, 'triangle', 880, 880, t + 0.05, 0.12, 0.24);
                this.tone(ctx, 'sine', 1175, 1320, t + 0.10, 0.22, 0.26);
                break;
            }
            case 'win': {
                this.tone(ctx, 'triangle', 523, 523, t, 0.09, 0.24);
                this.tone(ctx, 'triangle', 659, 659, t + 0.08, 0.09, 0.24);
                this.tone(ctx, 'triangle', 784, 784, t + 0.16, 0.09, 0.24);
                this.tone(ctx, 'sine', 1046, 1046, t + 0.24, 0.28, 0.28);
                break;
            }
            case 'lose': {
                this.tone(ctx, 'sawtooth', 330, 262, t, 0.14, 0.22);
                this.tone(ctx, 'sawtooth', 262, 196, t + 0.13, 0.16, 0.22);
                this.tone(ctx, 'sawtooth', 196, 130, t + 0.28, 0.24, 0.20);
                break;
            }
            default:
                break;
        }
    }

    private tone(
        ctx: AudioContextLike,
        type: string,
        startHz: number,
        endHz: number,
        when: number,
        duration: number,
        peakGain: number,
    ) {
        if (!this.master) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(30, startHz), when);
        if (endHz !== startHz && osc.frequency.exponentialRampToValueAtTime) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(30, endHz), when + duration);
        }
        gain.gain.setValueAtTime(0.0001, when);
        if (gain.gain.linearRampToValueAtTime) {
            gain.gain.linearRampToValueAtTime(peakGain, when + 0.008);
        } else {
            gain.gain.setValueAtTime(peakGain, when);
        }
        if (gain.gain.exponentialRampToValueAtTime) {
            gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
        }
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(when);
        osc.stop(when + duration + 0.02);
    }

    private noise(ctx: AudioContextLike, when: number, duration: number, peakGain: number, cutoffHz: number) {
        this.sweepNoise(ctx, when, duration, peakGain, cutoffHz, cutoffHz);
    }

    private sweepNoise(
        ctx: AudioContextLike,
        when: number,
        duration: number,
        peakGain: number,
        startCutoffHz: number,
        endCutoffHz: number,
    ) {
        if (!this.master || !ctx.createBufferSource || !ctx.createBuffer) return;
        if (!this.noiseBuffer) {
            const len = Math.max(1, Math.floor(ctx.sampleRate * 0.5));
            const buf = ctx.createBuffer(1, len, ctx.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
            this.noiseBuffer = buf;
        }
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, when);
        if (gain.gain.linearRampToValueAtTime) {
            gain.gain.linearRampToValueAtTime(peakGain, when + Math.min(0.025, duration * 0.25));
        } else {
            gain.gain.setValueAtTime(peakGain, when);
        }
        if (gain.gain.exponentialRampToValueAtTime) {
            gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
        }
        if (ctx.createBiquadFilter) {
            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(Math.max(80, startCutoffHz), when);
            if (endCutoffHz !== startCutoffHz && filter.frequency.exponentialRampToValueAtTime) {
                filter.frequency.exponentialRampToValueAtTime(Math.max(80, endCutoffHz), when + duration);
            }
            src.connect(filter);
            filter.connect(gain);
        } else {
            src.connect(gain);
        }
        gain.connect(this.master);
        src.start(when);
        src.stop(when + duration + 0.02);
    }

    private ensureContext(): AudioContextLike | null {
        if (this.ctx) return this.ctx;
        let created: AudioContextLike | null = null;
        const wx = this.getWx();
        if (wx?.createWebAudioContext) {
            try { created = wx.createWebAudioContext(); } catch { created = null; }
        }
        if (!created) {
            const g = globalThis as unknown as {
                AudioContext?: new () => AudioContextLike;
                webkitAudioContext?: new () => AudioContextLike;
            };
            const Ctor = g.AudioContext || g.webkitAudioContext;
            if (Ctor) {
                try { created = new Ctor(); } catch { created = null; }
            }
        }
        if (!created) return null;
        this.ctx = created;
        this.master = created.createGain();
        this.master.gain.setValueAtTime(this.muted ? 0 : 0.28, created.currentTime);
        this.master.connect(created.destination);
        return this.ctx;
    }

    private getWx(): WxLike | null {
        const g = globalThis as unknown as { wx?: WxLike };
        return g.wx ?? null;
    }

    private readMuted(): boolean {
        try {
            const wx = this.getWx();
            if (wx?.getStorageSync) return wx.getStorageSync(MUTE_KEY) === '1';
            const ls = (globalThis as unknown as { localStorage?: Storage }).localStorage;
            if (ls) return ls.getItem(MUTE_KEY) === '1';
        } catch { /* ignore */ }
        return false;
    }

    private writeMuted(muted: boolean) {
        const val = muted ? '1' : '0';
        try {
            const wx = this.getWx();
            if (wx?.setStorageSync) wx.setStorageSync(MUTE_KEY, val);
            const ls = (globalThis as unknown as { localStorage?: Storage }).localStorage;
            if (ls) ls.setItem(MUTE_KEY, val);
        } catch { /* ignore */ }
    }
}
