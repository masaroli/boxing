// ~25.6-second Street Fighter II-inspired 16-bit arcade intro soundtrack (150 BPM, 16 bars, D minor / F / G / A).
// Uses zero external audio assets — synthesized in real time with Web Audio API brass/lead/bass/drums.

export const INTRO_BPM = 150;
const STEP_SEC = 60 / INTRO_BPM / 4; // 16th note = 0.10s
const TOTAL_STEPS = 256; // 16 bars * 16 steps = 25.6s
export const INTRO_TRACK_DURATION_SEC = TOTAL_STEPS * STEP_SEC;

const LOOKAHEAD_SEC = 0.28;
const SCHEDULER_INTERVAL_MS = 90;

/** Convert MIDI note number (e.g. 62 = D4) to Hz. */
function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// MIDI helpers (octave 3..6)
const D3 = 50, G3 = 55, A3 = 57, Bb3 = 58, C4 = 60;
const D4 = 62, E4 = 64, F4 = 65, G4 = 67, A4 = 69, Bb4 = 70, C5 = 72;
const D5 = 74, E5 = 76, F5 = 77, G5 = 79, A5 = 81, Bb5 = 82, C6 = 84, D6 = 86;

interface NoteEvent {
  readonly step: number;
  readonly midi: number;
  readonly durSteps: number;
}

interface ChordEvent {
  readonly step: number;
  readonly notes: readonly number[];
  readonly durSteps: number;
}

// ───────────────────────────── 16-bar original SF2-inspired arcade score ─────────────────────────────

// Bars 0–3: Dramatic brass hits building tension
// Bars 4–7: Driving main hero theme A
// Bars 8–11: Rising heroic chorus B
// Bars 12–15: High-octave climax & big victorious power-brass resolve
const LEAD_EVENTS: readonly NoteEvent[] = [
  // Section 1: Opening arcade brass call (Bars 0–3, steps 0..63)
  { step: 0, midi: D5, durSteps: 6 },
  { step: 6, midi: F5, durSteps: 2 },
  { step: 8, midi: A5, durSteps: 6 },
  { step: 14, midi: G5, durSteps: 2 },
  { step: 16, midi: C5, durSteps: 6 },
  { step: 22, midi: E5, durSteps: 2 },
  { step: 24, midi: G5, durSteps: 6 },
  { step: 30, midi: F5, durSteps: 2 },
  { step: 32, midi: Bb4, durSteps: 6 },
  { step: 38, midi: D5, durSteps: 2 },
  { step: 40, midi: F5, durSteps: 6 },
  { step: 46, midi: G5, durSteps: 2 },
  { step: 48, midi: A5, durSteps: 4 },
  { step: 52, midi: G5, durSteps: 2 },
  { step: 54, midi: F5, durSteps: 2 },
  { step: 56, midi: E5, durSteps: 4 },
  { step: 60, midi: A4, durSteps: 2 },
  { step: 62, midi: C5, durSteps: 2 },

  // Section 2: Driving Hero Riff A (Bars 4–7, steps 64..127)
  { step: 64, midi: D5, durSteps: 4 },
  { step: 68, midi: D5, durSteps: 2 },
  { step: 70, midi: F5, durSteps: 2 },
  { step: 72, midi: G5, durSteps: 3 },
  { step: 75, midi: A5, durSteps: 3 },
  { step: 78, midi: G5, durSteps: 2 },
  { step: 80, midi: F5, durSteps: 4 },
  { step: 84, midi: E5, durSteps: 2 },
  { step: 86, midi: C5, durSteps: 2 },
  { step: 88, midi: D5, durSteps: 6 },
  { step: 94, midi: C5, durSteps: 2 },
  { step: 96, midi: Bb4, durSteps: 4 },
  { step: 100, midi: Bb4, durSteps: 2 },
  { step: 102, midi: D5, durSteps: 2 },
  { step: 104, midi: C5, durSteps: 4 },
  { step: 108, midi: E5, durSteps: 4 },
  { step: 112, midi: A5, durSteps: 4 },
  { step: 116, midi: G5, durSteps: 2 },
  { step: 118, midi: F5, durSteps: 2 },
  { step: 120, midi: E5, durSteps: 6 },
  { step: 126, midi: G5, durSteps: 2 },

  // Section 3: Rising Heroic Chorus B (Bars 8–11, steps 128..191)
  { step: 128, midi: Bb5, durSteps: 4 },
  { step: 132, midi: A5, durSteps: 2 },
  { step: 134, midi: G5, durSteps: 2 },
  { step: 136, midi: F5, durSteps: 4 },
  { step: 140, midi: G5, durSteps: 4 },
  { step: 144, midi: C6, durSteps: 4 },
  { step: 148, midi: Bb5, durSteps: 2 },
  { step: 150, midi: A5, durSteps: 2 },
  { step: 152, midi: G5, durSteps: 6 },
  { step: 158, midi: A5, durSteps: 2 },
  { step: 160, midi: D6, durSteps: 4 },
  { step: 164, midi: C6, durSteps: 2 },
  { step: 166, midi: Bb5, durSteps: 2 },
  { step: 168, midi: A5, durSteps: 4 },
  { step: 172, midi: F5, durSteps: 4 },
  { step: 176, midi: G5, durSteps: 3 },
  { step: 179, midi: A5, durSteps: 3 },
  { step: 182, midi: Bb5, durSteps: 2 },
  { step: 184, midi: A5, durSteps: 4 },
  { step: 188, midi: G5, durSteps: 2 },
  { step: 190, midi: A5, durSteps: 2 },

  // Section 4: Climax Finale & Power Resolve (Bars 12–15, steps 192..255)
  { step: 192, midi: D6, durSteps: 4 },
  { step: 196, midi: C6, durSteps: 2 },
  { step: 198, midi: A5, durSteps: 2 },
  { step: 200, midi: G5, durSteps: 3 },
  { step: 203, midi: A5, durSteps: 3 },
  { step: 206, midi: C6, durSteps: 2 },
  { step: 208, midi: Bb5, durSteps: 4 },
  { step: 212, midi: A5, durSteps: 2 },
  { step: 214, midi: G5, durSteps: 2 },
  { step: 216, midi: A5, durSteps: 6 },
  { step: 222, midi: F5, durSteps: 2 },
  { step: 224, midi: G5, durSteps: 4 },
  { step: 228, midi: A5, durSteps: 4 },
  { step: 232, midi: Bb5, durSteps: 4 },
  { step: 236, midi: C6, durSteps: 4 },
  { step: 240, midi: D6, durSteps: 14 },
];

const BAR_BASS_ROOTS: readonly number[] = [
  D3, C4 - 12, Bb3 - 12, A3 - 12,
  D3, C4 - 12, Bb3 - 12, A3 - 12,
  Bb3 - 12, C4 - 12, D3, A3 - 12,
  Bb3 - 12, C4 - 12, G3, D3,
];

const CHORD_STABS: readonly ChordEvent[] = [
  { step: 0, notes: [D4, A4], durSteps: 5 },
  { step: 16, notes: [C4, G4], durSteps: 5 },
  { step: 32, notes: [Bb3, F4], durSteps: 5 },
  { step: 48, notes: [A3, E4], durSteps: 4 },
  { step: 56, notes: [A3, E4, A4], durSteps: 4 },
  { step: 64, notes: [D4, F4, A4], durSteps: 3 },
  { step: 80, notes: [C4, E4, G4], durSteps: 3 },
  { step: 96, notes: [Bb3, D4, F4], durSteps: 3 },
  { step: 112, notes: [A3, E4, A4], durSteps: 3 },
  { step: 128, notes: [Bb3, F4, Bb4], durSteps: 4 },
  { step: 144, notes: [C4, G4, C5], durSteps: 4 },
  { step: 160, notes: [D4, A4, D5], durSteps: 4 },
  { step: 176, notes: [G4, Bb4, D5], durSteps: 3 },
  { step: 184, notes: [A4, C5, E5], durSteps: 4 },
  { step: 192, notes: [Bb3, F4, Bb4], durSteps: 4 },
  { step: 208, notes: [C4, G4, C5], durSteps: 4 },
  { step: 224, notes: [G4, Bb4], durSteps: 3 },
  { step: 232, notes: [A4, C5], durSteps: 3 },
  { step: 240, notes: [D4, A4, D5, A5], durSteps: 14 },
];

const LEAD_BY_STEP = new Map<number, NoteEvent>();
for (const ev of LEAD_EVENTS) LEAD_BY_STEP.set(ev.step, ev);

const CHORD_BY_STEP = new Map<number, ChordEvent>();
for (const ev of CHORD_STABS) CHORD_BY_STEP.set(ev.step, ev);

export interface IntroTrackController {
  readonly stop: () => void;
}

export function startSf2IntroTrack(
  ctx: AudioContext,
  destination: AudioNode,
  noiseBuffer: AudioBuffer,
): IntroTrackController {
  const trackGain = ctx.createGain();
  trackGain.gain.setValueAtTime(0.95, ctx.currentTime);
  trackGain.connect(destination);

  const activeSources = new Set<{ stop: (when?: number) => void }>();
  let stopped = false;
  let nextStep = 0;
  let nextStepTime = ctx.currentTime + 0.03;

  const trackSource = <T extends { stop: (when?: number) => void }>(src: T): T => {
    activeSources.add(src);
    return src;
  };

  const playBrassLead = (when: number, midi: number, durSec: number) => {
    const hz = midiToHz(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3400, when);
    filter.frequency.exponentialRampToValueAtTime(1400, when + durSec);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, when);
    env.gain.linearRampToValueAtTime(0.16, when + 0.018);
    env.gain.linearRampToValueAtTime(0.11, when + durSec * 0.65);
    env.gain.exponentialRampToValueAtTime(0.001, when + durSec + 0.03);

    const oscA = trackSource(ctx.createOscillator());
    oscA.type = 'sawtooth';
    oscA.frequency.setValueAtTime(hz, when);

    const oscB = trackSource(ctx.createOscillator());
    oscB.type = 'square';
    oscB.frequency.setValueAtTime(hz * 1.004, when); // classic subtle CPS-1 chorus detune

    oscA.connect(filter);
    oscB.connect(filter);
    filter.connect(env);
    env.connect(trackGain);

    oscA.start(when);
    oscB.start(when);
    oscA.stop(when + durSec + 0.04);
    oscB.stop(when + durSec + 0.04);
  };

  const playBass = (when: number, midi: number, durSec: number) => {
    const osc = trackSource(ctx.createOscillator());
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(midiToHz(midi), when);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(620, when);
    filter.frequency.exponentialRampToValueAtTime(220, when + durSec);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, when);
    env.gain.linearRampToValueAtTime(0.22, when + 0.01);
    env.gain.exponentialRampToValueAtTime(0.001, when + durSec);

    osc.connect(filter);
    filter.connect(env);
    env.connect(trackGain);

    osc.start(when);
    osc.stop(when + durSec + 0.02);
  };

  const playChordStab = (when: number, notes: readonly number[], durSec: number) => {
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.001, when);
    env.gain.linearRampToValueAtTime(0.085, when + 0.015);
    env.gain.exponentialRampToValueAtTime(0.001, when + durSec + 0.04);
    env.connect(trackGain);

    for (const midi of notes) {
      const osc = trackSource(ctx.createOscillator());
      osc.type = 'square';
      osc.frequency.setValueAtTime(midiToHz(midi), when);
      osc.connect(env);
      osc.start(when);
      osc.stop(when + durSec + 0.05);
    }
  };

  const playKick = (when: number) => {
    const osc = trackSource(ctx.createOscillator());
    osc.type = 'sine';
    osc.frequency.setValueAtTime(155, when);
    osc.frequency.exponentialRampToValueAtTime(42, when + 0.11);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.32, when);
    env.gain.exponentialRampToValueAtTime(0.001, when + 0.12);

    osc.connect(env);
    env.connect(trackGain);
    osc.start(when);
    osc.stop(when + 0.13);
  };

  const playSnare = (when: number) => {
    const src = trackSource(ctx.createBufferSource());
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1600, when);

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.2, when);
    env.gain.exponentialRampToValueAtTime(0.001, when + 0.11);

    src.connect(filter);
    filter.connect(env);
    env.connect(trackGain);
    src.start(when);
    src.stop(when + 0.12);
  };

  const playHiHat = (when: number, open: boolean) => {
    const src = trackSource(ctx.createBufferSource());
    src.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.setValueAtTime(6500, when);

    const dur = open ? 0.18 : 0.035;
    const env = ctx.createGain();
    env.gain.setValueAtTime(open ? 0.11 : 0.06, when);
    env.gain.exponentialRampToValueAtTime(0.001, when + dur);

    src.connect(filter);
    filter.connect(env);
    env.connect(trackGain);
    src.start(when);
    src.stop(when + dur + 0.01);
  };

  const scheduleStep = (step: number, when: number) => {
    const bar = Math.floor(step / 16);
    const inBar = step % 16;

    const lead = LEAD_BY_STEP.get(step);
    if (lead) {
      playBrassLead(when, lead.midi, lead.durSteps * STEP_SEC);
    }

    const chord = CHORD_BY_STEP.get(step);
    if (chord) {
      playChordStab(when, chord.notes, chord.durSteps * STEP_SEC);
    }

    // Pumping 8th-note synth-rock bassline (stops cleanly on final bar sustain after step 240)
    const root = BAR_BASS_ROOTS[bar] ?? D3;
    if (step < 240 && inBar % 2 === 0) {
      const octaveBoost = inBar % 4 === 2 ? 12 : 0;
      playBass(when, root + octaveBoost, STEP_SEC * 1.7);
    } else if (step === 240) {
      playBass(when, D3, STEP_SEC * 14);
    }

    // Arcade rock drums
    if (step < 240) {
      if (inBar === 0 || inBar === 6 || inBar === 8 || (bar >= 4 && inBar === 14)) {
        playKick(when);
      }
      if (inBar === 4 || inBar === 12 || (bar === 3 && inBar >= 12) || (bar === 14 && inBar >= 12)) {
        playSnare(when);
      }
      if (inBar % 2 === 0) {
        playHiHat(when, inBar === 0 && bar % 4 === 0);
      }
    } else if (step === 240) {
      playKick(when);
      playHiHat(when, true);
    }
  };

  const pump = () => {
    if (stopped) return;
    while (nextStep < TOTAL_STEPS && nextStepTime < ctx.currentTime + LOOKAHEAD_SEC) {
      scheduleStep(nextStep, nextStepTime);
      nextStep++;
      nextStepTime += STEP_SEC;
    }
    if (nextStep >= TOTAL_STEPS) {
      clearInterval(timerId);
    }
  };

  const timerId = setInterval(pump, SCHEDULER_INTERVAL_MS);
  pump();

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      clearInterval(timerId);
      const now = ctx.currentTime;
      trackGain.gain.cancelScheduledValues(now);
      trackGain.gain.setValueAtTime(Math.max(0.0001, trackGain.gain.value), now);
      trackGain.gain.linearRampToValueAtTime(0, now + 0.025);
      for (const src of activeSources) {
        try {
          src.stop(now + 0.03);
        } catch {
          // Source may have already finished
        }
      }
      activeSources.clear();
    },
  };
}
