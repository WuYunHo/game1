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

    consume(events: readonly CombatSfxEvent[]) {
        if (!events || events.length === 0) return;
        const now = Date.now();
        for (let i = 0; i < events.length; i++) {
            const ev = events[i];
            const minGap = ev.type === 'shot'
                ? 50
                : ev.type === 'hit'
                    ? 45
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
        if (ev.type === 'skill_wave' || (ev.type === 'kill' && (ev.intensity ?? 1) >= 3)) {
            strength = 'heavy';
        } else if (
            ev.type === 'crate_break'
            || ev.type === 'fever'
            || ev.type === 'hurt'
            || (ev.type === 'gate_good' && (ev.intensity ?? 1) >= 2)
        ) {
            strength = 'medium';
        } else if (
            ev.type === 'gate_upgrade'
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
        if (!this.master || !ctx.createBufferSource || !ctx.createBuffer) return;
        if (!this.noiseBuffer) {
            const len = Math.max(1, Math.floor(ctx.sampleRate * 0.4));
            const buf = ctx.createBuffer(1, len, ctx.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
            this.noiseBuffer = buf;
        }
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(peakGain, when);
        if (gain.gain.exponentialRampToValueAtTime) {
            gain.gain.exponentialRampToValueAtTime(0.0001, when + duration);
        }
        if (ctx.createBiquadFilter) {
            const filter = ctx.createBiquadFilter();
            filter.type = 'lowpass';
            filter.frequency.setValueAtTime(cutoffHz, when);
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
