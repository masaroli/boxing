// Zero-asset procedural Web Audio API sound engine for Boxing (v1).
// Provides retro arcade SFX + 25s Street Fighter II-inspired intro soundtrack + instant mute control.

import type { MatchEvent } from '../engine/matchEngine';
import { startSf2IntroTrack, type IntroTrackController } from './introTrack';
import { createNoiseBuffer, playFilteredNoise, type AudioGraph } from './synthPrimitives';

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

// Minimal valid 44-byte silent PCM WAV (1 sample at 8kHz) used to nudge older iOS Safari out of ambient/silent mode.
const SILENT_WAV_DATA_URI =
  'data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA';

function isAppleTouchBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent ?? '';
  return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && (navigator.maxTouchPoints ?? 0) > 1);
}

function enablePlaybackAudioSession(): void {
  if (typeof navigator !== 'undefined') {
    const navWithSession = navigator as Navigator & {
      audioSession?: { type: string };
    };
    if (navWithSession.audioSession) {
      try {
        navWithSession.audioSession.type = 'playback';
        return;
      } catch {
        // Fall through to silent <audio> unlock if audioSession is read-only
      }
    }
  }

  // Legacy iOS Safari (< 16.4) fallback: playing an inline silent WAV flips the hardware session to playback
  if (isAppleTouchBrowser() && typeof Audio === 'function') {
    try {
      const el = new Audio(SILENT_WAV_DATA_URI);
      el.setAttribute('playsinline', '');
      void el.play?.().catch(() => {
        // Ignore autoplay rejections
      });
    } catch {
      // Ignore environments without HTMLAudioElement playback
    }
  }
}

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

function playTone(
  graph: AudioGraph,
  options: {
    readonly type: OscillatorType;
    readonly startHz: number;
    readonly endHz?: number;
    readonly delay?: number;
    readonly dur: number;
    readonly gain: number;
  },
): void {
  const { ctx, destination } = graph;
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
  env.connect(destination);
  osc.start(when);
  osc.stop(when + options.dur + 0.015);
}

function playRingBellStrike(graph: AudioGraph, delay = 0, dur = 0.55): void {
  const partials: readonly [number, number][] = [
    [880, 0.22],
    [1326, 0.16],
    [2112, 0.11],
    [3175, 0.07],
  ];
  for (const [hz, gain] of partials) {
    playTone(graph, { type: 'sine', startHz: hz, delay, dur, gain });
  }
}

function synthesizeSfx(graph: AudioGraph, id: SfxId): void {
  const now = graph.ctx.currentTime;

  switch (id) {
    case 'menu-move':
      playTone(graph, { type: 'square', startHz: 740, endHz: 980, dur: 0.045, gain: 0.12 });
      break;

    case 'menu-confirm':
      playTone(graph, { type: 'square', startHz: 523.25, dur: 0.06, gain: 0.16 });
      playTone(graph, { type: 'square', startHz: 783.99, delay: 0.055, dur: 0.1, gain: 0.18 });
      break;

    case 'menu-back':
      playTone(graph, { type: 'square', startHz: 440, endHz: 260, dur: 0.09, gain: 0.14 });
      break;

    case 'bell':
      playRingBellStrike(graph, 0, 0.62);
      break;

    case 'closing-bell':
      playRingBellStrike(graph, 0, 0.22);
      playRingBellStrike(graph, 0.16, 0.22);
      playRingBellStrike(graph, 0.32, 0.58);
      break;

    case 'jab':
      playFilteredNoise(graph, {
        filterType: 'bandpass',
        startHz: 1950,
        endHz: 900,
        when: now,
        dur: 0.055,
        gain: 0.32,
      });
      playTone(graph, { type: 'triangle', startHz: 390, endHz: 145, dur: 0.065, gain: 0.26 });
      break;

    case 'power':
      playTone(graph, { type: 'sine', startHz: 195, endHz: 38, dur: 0.16, gain: 0.52 });
      playTone(graph, { type: 'sawtooth', startHz: 145, endHz: 58, dur: 0.11, gain: 0.22 });
      playFilteredNoise(graph, {
        filterType: 'lowpass',
        startHz: 950,
        endHz: 220,
        when: now,
        dur: 0.11,
        gain: 0.42,
      });
      break;

    case 'block':
      playTone(graph, { type: 'triangle', startHz: 290, endHz: 150, dur: 0.055, gain: 0.22 });
      playFilteredNoise(graph, {
        filterType: 'bandpass',
        startHz: 1100,
        when: now,
        dur: 0.035,
        gain: 0.18,
      });
      break;

    case 'rope':
      playTone(graph, { type: 'triangle', startHz: 125, endHz: 72, dur: 0.07, gain: 0.26 });
      playTone(graph, { type: 'sine', startHz: 78, endHz: 118, delay: 0.05, dur: 0.08, gain: 0.18 });
      break;

    case 'streak-flurry':
      [523.25, 659.25, 783.99, 1046.5].forEach((hz, idx) => {
        playTone(graph, { type: 'square', startHz: hz, delay: idx * 0.05, dur: 0.12, gain: 0.18 });
      });
      break;

    case 'streak-outclassing':
      [587.33, 739.99, 880, 1174.66, 1479.98].forEach((hz, idx) => {
        playTone(graph, { type: 'sawtooth', startHz: hz, delay: idx * 0.048, dur: 0.15, gain: 0.16 });
        playTone(graph, { type: 'square', startHz: hz * 0.5, delay: idx * 0.048, dur: 0.12, gain: 0.1 });
      });
      break;

    case 'streak-dominating':
      [659.25, 830.61, 987.77, 1318.51, 1661.22, 1975.53].forEach((hz, idx) => {
        playTone(graph, { type: 'sawtooth', startHz: hz, delay: idx * 0.045, dur: 0.18, gain: 0.18 });
        playTone(graph, { type: 'triangle', startHz: hz * 0.5, delay: idx * 0.045, dur: 0.16, gain: 0.14 });
      });
      break;

    case 'ko':
      playTone(graph, { type: 'sine', startHz: 180, endHz: 32, dur: 0.28, gain: 0.55 });
      playFilteredNoise(graph, {
        filterType: 'lowpass',
        startHz: 1200,
        endHz: 140,
        when: now,
        dur: 0.24,
        gain: 0.4,
      });
      [523.25, 659.25, 783.99, 1046.5].forEach((hz, idx) => {
        playTone(graph, {
          type: 'sawtooth',
          startHz: hz,
          delay: 0.22 + idx * 0.09,
          dur: idx === 3 ? 0.45 : 0.11,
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
  let appliedGain = muted ? 0 : MASTER_VOLUME;
  let graph: (AudioGraph & { readonly masterGain: GainNode }) | null = null;
  let introTrack: IntroTrackController | null = null;

  let playbackSessionEnabled = false;

  const ensureGraph = (): (AudioGraph & { readonly masterGain: GainNode }) | null => {
    if (graph) return graph;
    const ctx = createContext();
    if (!ctx) return null;
    const masterGain = ctx.createGain();
    const initial = muted ? 0 : MASTER_VOLUME;
    // Set intrinsic gain.value directly before connecting so initial unlock never spikes from 1.0
    masterGain.gain.value = initial;
    masterGain.gain.setValueAtTime(initial, ctx.currentTime);
    masterGain.connect(ctx.destination);
    appliedGain = initial;
    graph = { ctx, destination: masterGain, masterGain, noiseBuffer: createNoiseBuffer(ctx) };
    return graph;
  };

  const applyMute = () => {
    const target = muted ? 0 : MASTER_VOLUME;
    if (!graph || target === appliedGain) return;
    const { ctx, masterGain } = graph;
    const now = ctx.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setValueAtTime(appliedGain, now);
    masterGain.gain.linearRampToValueAtTime(target, now + 0.015);
    masterGain.gain.value = target;
    appliedGain = target;
  };

  const stopIntroTrack = () => {
    introTrack?.stop();
    introTrack = null;
  };

  return {
    unlock: () => {
      if (!playbackSessionEnabled) {
        playbackSessionEnabled = true;
        enablePlaybackAudioSession();
      }
      const g = ensureGraph();
      if (!g) return;
      if (g.ctx.state === 'suspended') {
        void g.ctx.resume().catch(() => {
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
      const g = ensureGraph();
      if (!g) return;
      stopIntroTrack();
      introTrack = startSf2IntroTrack(g);
    },

    stopIntroTrack,

    playSfx: (id: SfxId) => {
      if (muted) return;
      const g = ensureGraph();
      if (!g) return;
      if (g.ctx.state === 'suspended') {
        void g.ctx.resume().catch(() => {});
      }
      synthesizeSfx(g, id);
    },

    dispose: () => {
      stopIntroTrack();
      if (graph) {
        void graph.ctx.close().catch(() => {});
        graph = null;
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
