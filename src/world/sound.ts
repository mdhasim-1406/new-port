/**
 * Quiet natural sound, synthesised in the browser: no notes, no melody. First version written by KREAT-IQ.
 * Sky is slow wind, space is a low hush, travel is air rushing past, and a crossing is fine running sand.
 */
const LEVEL = 0.18;

/** A few seconds of stereo noise that loops without a seam. `shape` turns white noise into the wanted texture. */
function texture(ctx: AudioContext, seconds: number, shape: () => (white: number) => number) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const fade = Math.floor(ctx.sampleRate * 0.5);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const next = shape();
    const raw = Float32Array.from({ length: length + fade }, () => next(Math.random() * 2 - 1));
    const out = buffer.getChannelData(channel);
    out.set(raw.subarray(0, length));
    for (let i = 0; i < fade; i++) {
      const k = (i / fade) * (Math.PI / 2);
      out[i] = raw[i] * Math.sin(k) + raw[length + i] * Math.cos(k);
    }
  }
  return buffer;
}

const soft = () => {
  let last = 0;
  return (white: number) => (last = (last + 0.04 * white) / 1.04) * 6;
};
/** Mostly silence with single soft ticks, like grains landing. */
const grains = () => {
  let ring = 0;
  return (white: number) => {
    ring *= 0.86;
    if (Math.random() < 0.004) ring += white;
    return ring * white;
  };
};

function build(ctx: AudioContext) {
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  const layer = (buffer: AudioBuffer, type: BiquadFilterType, frequency: number, rate = 1) => {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = rate;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = 0.4;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    return { filter, gain };
  };
  const air = texture(ctx, 9, soft);
  const wind = layer(air, 'lowpass', 520);
  const hush = layer(air, 'lowpass', 210, 0.6);
  const rush = layer(air, 'bandpass', 500, 1.3);
  const sand = layer(texture(ctx, 5, grains), 'highpass', 2400);
  // Two slow swells that never line up, so the wind breathes instead of repeating.
  for (const [rate, depth] of [[0.071, 170], [0.113, 110]]) {
    const swell = ctx.createOscillator();
    const amount = ctx.createGain();
    swell.frequency.value = rate;
    amount.gain.value = depth;
    swell.connect(amount).connect(wind.filter.frequency);
    swell.start();
  }
  return { ctx, master, wind, hush, rush, sand };
}

export function createAmbience() {
  let graph: ReturnType<typeof build> | null = null;
  let on = false;
  let sleep: ReturnType<typeof setTimeout> | undefined;
  let heard = [-1, -1, -1];

  const wake = () => {
    if (!graph) return;
    clearTimeout(sleep);
    const { ctx, master } = graph;
    const audible = on && !document.hidden;
    if (audible) void ctx.resume();
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(audible ? LEVEL : 0, ctx.currentTime, audible ? 0.9 : 0.15);
    if (!audible) sleep = setTimeout(() => void ctx.suspend(), 900);
  };

  return {
    start() {
      graph ??= build(new AudioContext());
      on = true;
      heard = [-1, -1, -1];
      document.addEventListener('visibilitychange', wake);
      wake();
    },
    stop() {
      on = false;
      document.removeEventListener('visibilitychange', wake);
      wake();
    },
    dispose() {
      document.removeEventListener('visibilitychange', wake);
      clearTimeout(sleep);
      void graph?.ctx.close();
      graph = null;
    },
    /** speed: how fast the camera travels. space: 0 sky, 1 space. sift: how much sand is in the air. All 0 to 1. */
    follow(speed: number, space: number, sift: number) {
      const next = [speed, space, sift];
      if (!on || !graph || next.every((v, i) => Math.abs(v - heard[i]) < 0.01)) return;
      heard = next;
      const { ctx, wind, hush, rush, sand } = graph;
      const to = (param: AudioParam, value: number, ease: number) => param.setTargetAtTime(value, ctx.currentTime, ease);
      to(wind.gain.gain, 0.2 * (1 - space), 0.6);
      to(hush.gain.gain, 0.22 * space, 0.6);
      to(rush.gain.gain, 0.32 * speed * speed * (1 - space * 0.45), 0.25);
      to(rush.filter.frequency, 320 + speed * 520, 0.3);
      to(sand.gain.gain, 0.5 * sift, 0.5);
    },
  };
}
