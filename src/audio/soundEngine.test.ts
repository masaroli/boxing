import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MatchEvent } from '../engine/matchEngine';
import { INTRO_TRACK_DURATION_SEC } from './introTrack';
import {
  createWebAudioSoundEngine,
  dispatchMatchEventsToAudio,
  type SfxId,
  type SoundEngine,
} from './soundEngine';

function createFakeAudioContext() {
  let currentTime = 0;
  const oscillators: Array<{
    type: OscillatorType;
    frequency: { setValueAtTime: ReturnType<typeof vi.fn>; exponentialRampToValueAtTime: ReturnType<typeof vi.fn> };
    connect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }> = [];
  const gains: Array<{
    gain: {
      value: number;
      setValueAtTime: ReturnType<typeof vi.fn>;
      linearRampToValueAtTime: ReturnType<typeof vi.fn>;
      exponentialRampToValueAtTime: ReturnType<typeof vi.fn>;
      cancelScheduledValues: ReturnType<typeof vi.fn>;
    };
    connect: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  }> = [];
  const bufferSources: Array<{
    buffer: AudioBuffer | null;
    connect: ReturnType<typeof vi.fn>;
    start: ReturnType<typeof vi.fn>;
    stop: ReturnType<typeof vi.fn>;
  }> = [];

  const ctx = {
    state: 'suspended' as AudioContextState,
    sampleRate: 44100,
    get currentTime() {
      return currentTime;
    },
    advanceTime(sec: number) {
      currentTime += sec;
    },
    destination: {},
    resume: vi.fn().mockImplementation(async () => {
      ctx.state = 'running';
    }),
    close: vi.fn().mockResolvedValue(undefined),
    createGain: vi.fn().mockImplementation(() => {
      const node = {
        gain: {
          value: 1,
          setValueAtTime: vi.fn(),
          linearRampToValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
          cancelScheduledValues: vi.fn(),
        },
        connect: vi.fn(),
        disconnect: vi.fn(),
      };
      gains.push(node);
      return node;
    }),
    createOscillator: vi.fn().mockImplementation(() => {
      const osc = {
        type: 'sine' as OscillatorType,
        frequency: {
          setValueAtTime: vi.fn(),
          exponentialRampToValueAtTime: vi.fn(),
        },
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      oscillators.push(osc);
      return osc;
    }),
    createBiquadFilter: vi.fn().mockImplementation(() => ({
      type: 'lowpass' as BiquadFilterType,
      frequency: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      Q: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
    })),
    createBuffer: vi.fn().mockImplementation((channels: number, length: number, sampleRate: number) => {
      const data = new Float32Array(length);
      return {
        numberOfChannels: channels,
        length,
        sampleRate,
        getChannelData: () => data,
      } as unknown as AudioBuffer;
    }),
    createBufferSource: vi.fn().mockImplementation(() => {
      const src = {
        buffer: null as AudioBuffer | null,
        connect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
      };
      bufferSources.push(src);
      return src;
    }),
  };

  return { ctx, oscillators, gains, bufferSources };
}

describe('Web Audio sound engine & SF2-inspired 25s intro sequencer', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('unlocks lazily on gesture, schedules the ~25s SF2 intro soundtrack, and fades/stops cleanly on skip', () => {
    expect(INTRO_TRACK_DURATION_SEC).toBeGreaterThanOrEqual(24);
    expect(INTRO_TRACK_DURATION_SEC).toBeLessThanOrEqual(26.5);

    const fake = createFakeAudioContext();
    const factory = vi.fn(() => fake.ctx as unknown as AudioContext);
    const engine = createWebAudioSoundEngine({ createContext: factory });

    // Never creates an AudioContext before user gesture
    expect(factory).not.toHaveBeenCalled();

    engine.unlock();
    expect(factory).toHaveBeenCalledTimes(1);
    expect(fake.ctx.resume).toHaveBeenCalledTimes(1);

    engine.startIntroTrack();
    expect(fake.oscillators.length).toBeGreaterThan(4);

    // Advancing time schedules additional intro soundtrack measures
    const countAfterStart = fake.oscillators.length;
    fake.ctx.advanceTime(1.6);
    vi.advanceTimersByTime(1600);
    expect(fake.oscillators.length).toBeGreaterThan(countAfterStart);

    // Skipping to Character Select stops scheduling and fades out the track gain cleanly
    engine.stopIntroTrack();
    const countAfterStop = fake.oscillators.length;
    fake.ctx.advanceTime(2.0);
    vi.advanceTimersByTime(2000);
    expect(fake.oscillators.length).toBe(countAfterStop);

    engine.dispose();
    expect(fake.ctx.close).toHaveBeenCalledTimes(1);
  });

  it('silences and restores master gain immediately on mute toggle and synthesizes every retro SFX without throwing', () => {
    const fake = createFakeAudioContext();
    const engine = createWebAudioSoundEngine({
      createContext: () => fake.ctx as unknown as AudioContext,
      initialMuted: false,
    });

    engine.unlock();
    const masterGain = fake.gains[0];
    expect(masterGain.gain.value).toBeGreaterThan(0);

    engine.setMuted(true);
    expect(masterGain.gain.value).toBe(0);

    engine.setMuted(false);
    expect(masterGain.gain.value).toBeGreaterThan(0);

    const allSfx: readonly SfxId[] = [
      'menu-move',
      'menu-confirm',
      'menu-back',
      'bell',
      'closing-bell',
      'jab',
      'power',
      'block',
      'rope',
      'streak-flurry',
      'streak-outclassing',
      'streak-dominating',
      'ko',
    ];

    for (const sfx of allSfx) {
      const beforeOsc = fake.oscillators.length;
      const beforeBuf = fake.bufferSources.length;
      engine.playSfx(sfx);
      expect(fake.oscillators.length + fake.bufferSources.length).toBeGreaterThan(
        beforeOsc + beforeBuf,
      );
    }

    engine.dispose();
  });

  it('keeps master gain silent at 0 on muted unlock without spiking from Web Audio default 1.0', () => {
    const fake = createFakeAudioContext();
    const engine = createWebAudioSoundEngine({
      createContext: () => fake.ctx as unknown as AudioContext,
      initialMuted: true,
    });

    engine.unlock();
    const masterGain = fake.gains[0];
    expect(masterGain.gain.value).toBe(0);
    expect(masterGain.gain.cancelScheduledValues).not.toHaveBeenCalled();
    expect(masterGain.gain.linearRampToValueAtTime).not.toHaveBeenCalled();

    engine.dispose();
  });

  it('configures navigator.audioSession playback mode on unlock so iOS silent switch does not mute game audio', () => {
    const audioSession = { type: 'ambient' };
    Object.defineProperty(navigator, 'audioSession', {
      value: audioSession,
      configurable: true,
    });
    try {
      const fake = createFakeAudioContext();
      const engine = createWebAudioSoundEngine({
        createContext: () => fake.ctx as unknown as AudioContext,
      });

      engine.unlock();
      expect(audioSession.type).toBe('playback');
      engine.dispose();
    } finally {
      delete (navigator as unknown as { audioSession?: unknown }).audioSession;
    }
  });

  it('fails gracefully without throwing when Web Audio API is unavailable', () => {
    const engine = createWebAudioSoundEngine({ createContext: () => null });
    expect(() => {
      engine.unlock();
      engine.startIntroTrack();
      engine.playSfx('bell');
      engine.setMuted(true);
      engine.stopIntroTrack();
      engine.dispose();
    }).not.toThrow();
  });

  it('maps simulation MatchEvents cleanly to distinct retro SFX cues', () => {
    const played: SfxId[] = [];
    const mockAudio: SoundEngine = {
      unlock: vi.fn(),
      setMuted: vi.fn(),
      startIntroTrack: vi.fn(),
      stopIntroTrack: vi.fn(),
      playSfx: (id) => played.push(id),
      dispose: vi.fn(),
    };

    const events: MatchEvent[] = [
      { type: 'bell', tick: 90 },
      { type: 'punch-landed', attacker: 'left', defender: 'right', arm: 'left', points: 1, kind: 'jab', x: 100, y: 100, tick: 100 },
      { type: 'punch-landed', attacker: 'left', defender: 'right', arm: 'right', points: 2, kind: 'power', x: 102, y: 104, tick: 115 },
      { type: 'punch-blocked', attacker: 'right', defender: 'left', arm: 'left', x: 96, y: 90, tick: 120 },
      { type: 'rope-bounce', fighter: 'right', wall: 'right', tick: 122 },
      { type: 'streak-milestone', fighter: 'left', streak: 5, label: 'Flurry!', color: 'yellow', x: 110, y: 100, tick: 140 },
      { type: 'streak-milestone', fighter: 'left', streak: 10, label: 'Outclassing!', color: 'red', x: 110, y: 100, tick: 180 },
      { type: 'streak-milestone', fighter: 'left', streak: 20, label: 'Dominating!', color: 'blue', x: 110, y: 100, tick: 240 },
      { type: 'match-ended', outcome: { reason: 'ko', winner: 'left' }, tick: 250 },
      { type: 'match-ended', outcome: { reason: 'draw' }, tick: 3690 },
    ];

    dispatchMatchEventsToAudio(mockAudio, events);

    expect(played).toEqual([
      'bell',
      'jab',
      'power',
      'block',
      'rope',
      'streak-flurry',
      'streak-outclassing',
      'streak-dominating',
      'ko',
      'closing-bell',
    ]);
  });
});
