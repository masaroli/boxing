// Shared Web Audio synthesis context and noise-burst primitive used by SFX and intro sequencer.

export interface AudioGraph {
  readonly ctx: AudioContext;
  readonly destination: AudioNode;
  readonly noiseBuffer: AudioBuffer;
}

export interface NoiseBurstOptions {
  readonly filterType: BiquadFilterType;
  readonly startHz: number;
  readonly endHz?: number;
  readonly when: number;
  readonly dur: number;
  readonly gain: number;
  readonly stopTail?: number;
}

export function createNoiseBuffer(ctx: AudioContext): AudioBuffer {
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

export function playFilteredNoise(
  graph: AudioGraph,
  options: NoiseBurstOptions,
): AudioBufferSourceNode {
  const { ctx, destination, noiseBuffer } = graph;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer;

  const filter = ctx.createBiquadFilter();
  filter.type = options.filterType;
  filter.frequency.setValueAtTime(options.startHz, options.when);
  if (options.endHz !== undefined) {
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(40, options.endHz),
      options.when + options.dur,
    );
  }

  const env = ctx.createGain();
  env.gain.setValueAtTime(options.gain, options.when);
  env.gain.exponentialRampToValueAtTime(0.001, options.when + options.dur);

  src.connect(filter);
  filter.connect(env);
  env.connect(destination);
  src.start(options.when);
  src.stop(options.when + options.dur + (options.stopTail ?? 0.015));
  return src;
}
