// Zero-asset procedural Web Audio API sound engine for Boxing (v1).
// Provides retro arcade SFX + 25s Street Fighter II-inspired intro soundtrack + instant mute control.

import type { MatchEvent } from '../engine/matchEngine';
import { startSf2IntroTrack, type IntroTrackController } from './introTrack';

export type SfxId =
  | 'menu-move'
  | 'menu-confirm'
  | 'menu-back'
  | 'bell'
  | 'closing-bell'
  | 'jab'
  | 'power'
  | 'block'
  | 'rope'
  | 'streak-flurry'
  | 'streak-outclassing'
  | 'streak-dominating'
  | 'ko';

export interface SoundEngine {
  readonly unlock: () => void;
  readonly setMuted: (muted: boolean) => void;
  readonly startIntroTrack: () => void;
  readonly stopIntroTrack: () => void;
  readonly playSfx: (id: SfxId) => void;
  readonly dispose: () => void;
}

export interface WebAudioSoundEngineOptions {
  readonly initialMuted?: boolean;
  readonly createContext?: () => AudioContext | null;
}

const MASTER_VOLUME = 0.36;

function createBrowserAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!ctor) return null;
  try {
    return new ctor();
  } catch {
    return null;
  }
}

function createNoiseBuffer(ctx: AudioContext): AudioBuffer {
  const length = Math.max(1, Math.floor(ctx.sampleRate * 0.6));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  // Deterministic white-noise fill so synthesis never depends on Math.random()
  let state = 0x12345678;
  for (let i = 0; i < length; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    data[i] = (state / 0xffffffff) * 2 - 1;
  }
  return buffer;
}

function playTone(
  ctx: AudioContext,
  dest: AudioNode,
  options: {
    readonly type: OscillatorType;
    readonly startHz: number;
    readonly endHz?: number;
    readonly delay?: number;
    readonly dur: number;
    readonly gain: number;
  },
): void {
  const when = ctx.currentTime + (options.delay ?? 0);
  const osc = ctx.createOscillator();
  osc.type = options.type;
  osc.frequency.setValueAtTime(options.startHz, when);
  if (options.endHz !== undefined && options.endHz !== options.startHz) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, options.endHz), when + options.dur);
  }

  const env = ctx.createGain();
  env.gain.setValueAtTime(0.001, when);
  env.gain.linearRampToValueAtTime(options.gain, when + Math.min(0.01, options.dur * 0.2));
  env.gain.exponentialRampToValueAtTime(0.001, when + options.dur);

  osc.connect(env);
  env.connect(dest);
  osc.start(when);
  osc.stop(when + options.dur + 0.015);
}

function playNoiseBurst(
  ctx: AudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  options: {
    readonly filterType: BiquadFilterType;
    readonly startHz: number;
    readonly endHz?: number;
    readonly delay?: number;
    readonly dur: number;
    readonly gain: number;
  },
): void {
  const when = ctx.currentTime + (options.delay ?? 0);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = options.filterType;
  filter.frequency.setValueAtTime(options.startHz, when);
  if (options.endHz !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, options.endHz), when + options.dur);
  }

  const env = ctx.createGain();
  env.gain.setValueAtTime(options.gain, when);
  env.gain.exponentialRampToValueAtTime(0.001, when + options.dur);

  src.connect(filter);
  filter.connect(env);
  env.connect(dest);
  src.start(when);
  src.stop(when + options.dur + 0.015);
}

function playRingBellStrike(ctx: AudioContext, dest: AudioNode, delay = 0, dur = 0.55): void {
  // Metallic inharmonic boxing bell partials
  const partials: readonly [number, number][] = [
    [880, 0.22],
    [1326, 0.16],
    [2112, 0.11],
    [3175, 0.07],
  ];
  for (const [hz, gain] of partials) {
    playTone(ctx, dest, { type: 'sine', startHz: hz, delay, dur, gain });
  }
}

function synthesizeSfx(
  ctx: AudioContext,
  dest: AudioNode,
  noiseBuffer: AudioBuffer,
  id: SfxId,
): void {
  switch (id) {
    case 'menu-move':
      playTone(ctx, dest, { type: 'square', startHz: 740, endHz: 980, dur: 0.045, gain: 0.12 });
      break;

    case 'menu-confirm':
      playTone(ctx, dest, { type: 'square', startHz: 523.25, dur: 0.06, gain: 0.16 });
      playTone(ctx, dest, { type: 'square', startHz: 783.99, delay: 0.055, dur: 0.1, gain: 0.18 });
      break;

    case 'menu-back':
      playTone(ctx, dest, { type: 'square', startHz: 440, endHz: 260, dur: 0.09, gain: 0.14 });
      break;

    case 'bell':
      playRingBellStrike(ctx, dest, 0, 0.62);
      break;

    case 'closing-bell':
      playRingBellStrike(ctx, dest, 0, 0.22);
      playRingBellStrike(ctx, dest, 0.16, 0.22);
      playRingBellStrike(ctx, dest, 0.32, 0.58);
      break;

    case 'jab':
      // Crisp 1pt jab snap
      playNoiseBurst(ctx, dest, noiseBuffer, {
        filterType: 'bandpass',
        startHz: 1950,
        endHz: 900,
        dur: 0.055,
        gain: 0.32,
      });
      playTone(ctx, dest, { type: 'triangle', startHz: 390, endHz: 145, dur: 0.065, gain: 0.26 });
      break;

    case 'power':
      // Heavy, unmistakable 2pt power punch thud
      playTone(ctx, dest, { type: 'sine', startHz: 195, endHz: 38, dur: 0.16, gain: 0.52 });
      playTone(ctx, dest, { type: 'sawtooth', startHz: 145, endHz: 58, dur: 0.11, gain: 0.22 });
      playNoiseBurst(ctx, dest, noiseBuffer, {
        filterType: 'lowpass',
        startHz: 950,
        endHz: 220,
        dur: 0.11,
        gain: 0.42,
      });
      break;

    case 'block':
      // Tight padded-leather glove block
      playTone(ctx, dest, { type: 'triangle', startHz: 290, endHz: 150, dur: 0.055, gain: 0.22 });
      playNoiseBurst(ctx, dest, noiseBuffer, {
        filterType: 'bandpass',
        startHz: 1100,
        dur: 0.035,
        gain: 0.18,
      });
      break;

    case 'rope':
      // Elastic rope bounce thump/twang
      playTone(ctx, dest, { type: 'triangle', startHz: 125, endHz: 72, dur: 0.07, gain: 0.26 });
      playTone(ctx, dest, { type: 'sine', startHz: 78, endHz: 118, delay: 0.05, dur: 0.08, gain: 0.18 });
      break;

    case 'streak-flurry':
      // 5-hit Yellow "Flurry!" rising major triad sting
      [523.25, 659.25, 783.99, 1046.5].forEach((hz, idx) => {
        playTone(ctx, dest, { type: 'square', startHz: hz, delay: idx * 0.05, dur: 0.12, gain: 0.18 });
      });
      break;

    case 'streak-outclassing':
      // 10-hit Red "Outclassing!" energetic power fanfare
      [587.33, 739.99, 880, 1174.66, 1479.98].forEach((hz, idx) => {
        playTone(ctx, dest, { type: 'sawtooth', startHz: hz, delay: idx * 0.048, dur: 0.15, gain: 0.16 });
        playTone(ctx, dest, { type: 'square', startHz: hz * 0.5, delay: idx * 0.048, dur: 0.12, gain: 0.1 });
      });
      break;

    case 'streak-dominating':
      // 20-hit Blue "Dominating!" heroic overdrive arpeggio
      [659.25, 830.61, 987.77, 1318.51, 1661.22, 1975.53].forEach((hz, idx) => {
        playTone(ctx, dest, { type: 'sawtooth', startHz: hz, delay: idx * 0.045, dur: 0.18, gain: 0.18 });
        playTone(ctx, dest, { type: 'triangle', startHz: hz * 0.5, delay: idx * 0.045, dur: 0.16, gain: 0.14 });
      });
      break;

    case 'ko':
      // Dramatic knockout boom + arcade victory brass fanfare
      playTone(ctx, dest, { type: 'sine', startHz: 180, endHz: 32, dur: 0.28, gain: 0.55 });
      playNoiseBurst(ctx, dest, noiseBuffer, {
        filterType: 'lowpass',
        startHz: 1200,
        endHz: 140,
        dur: 0.24,
        gain: 0.4,
      });
      [523.25, 659.25, 783.99, 1046.5].forEach((hz, idx) => {
        const isFinal = idx === 3;
        playTone(ctx, dest, {
          type: 'sawtooth',
          startHz: hz,
          delay: 0.22 + idx * 0.09,
          dur: isFinal ? 0.45 : 0.11,
          gain: 0.19,
        });
      });
      break;
  }
}

export function createWebAudioSoundEngine(
  options: WebAudioSoundEngineOptions = {},
): SoundEngine {
  const createContext = options.createContext ?? createBrowserAudioContext;
  let muted = options.initialMuted ?? false;
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let noiseBuffer: AudioBuffer | null = null;
  let introTrack: IntroTrackController | null = null;

  const ensureContext = (): AudioContext | null => {
    if (ctx) return ctx;
    const created = createContext();
    if (!created) return null;
    ctx = created;
    masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(muted ? 0 : MASTER_VOLUME, ctx.currentTime);
    masterGain.connect(ctx.destination);
    noiseBuffer = createNoiseBuffer(ctx);
    return ctx;
  };

  const applyMute = () => {
    if (!ctx || !masterGain) return;
    const now = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(masterGain.gain.value, now);
    masterGain.gain.linearRampToValueAtTime(muted ? 0 : MASTER_VOLUME, now + 0.015);
  };

  const stopIntroTrack = () => {
    introTrack?.stop();
    introTrack = null;
  };

  return {
    unlock: () => {
      const audioCtx = ensureContext();
      if (!audioCtx) return;
      if (audioCtx.state === 'suspended') {
        void audioCtx.resume().catch(() => {
          // Ignore autoplay rejections gracefully
        });
      }
      applyMute();
    },

    setMuted: (nextMuted: boolean) => {
      muted = nextMuted;
      applyMute();
    },

    startIntroTrack: () => {
      const audioCtx = ensureContext();
      if (!audioCtx || !masterGain || !noiseBuffer) return;
      stopIntroTrack();
      introTrack = startSf2IntroTrack(audioCtx, masterGain, noiseBuffer);
    },

    stopIntroTrack,

    playSfx: (id: SfxId) => {
      if (muted) return;
      const audioCtx = ensureContext();
      if (!audioCtx || !masterGain || !noiseBuffer) return;
      if (audioCtx.state === 'suspended') {
        void audioCtx.resume().catch(() => {});
      }
      synthesizeSfx(audioCtx, masterGain, noiseBuffer, id);
    },

    dispose: () => {
      stopIntroTrack();
      if (ctx) {
        void ctx.close().catch(() => {});
        ctx = null;
        masterGain = null;
        noiseBuffer = null;
      }
    },
  };
}

/** Pure simulation-event-to-SFX dispatcher used by the match loop. */
export function dispatchMatchEventsToAudio(
  audio: SoundEngine,
  events: readonly MatchEvent[],
): void {
  for (const event of events) {
    if (event.type === 'bell') {
      audio.playSfx('bell');
    } else if (event.type === 'punch-blocked') {
      audio.playSfx('block');
    } else if (event.type === 'punch-landed') {
      audio.playSfx(event.kind === 'power' ? 'power' : 'jab');
    } else if (event.type === 'rope-bounce') {
      audio.playSfx('rope');
    } else if (event.type === 'streak-milestone') {
      if (event.streak === 5) audio.playSfx('streak-flurry');
      else if (event.streak === 10) audio.playSfx('streak-outclassing');
      else audio.playSfx('streak-dominating');
    } else if (event.type === 'match-ended') {
      audio.playSfx(event.outcome.reason === 'ko' ? 'ko' : 'closing-bell');
    }
  }
}
