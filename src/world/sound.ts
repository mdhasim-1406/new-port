/** Sky ambience, synthesised in the browser. First version written by KREAT-IQ. */
export function createAmbience() {
  let ctx: AudioContext | null = null;
  let windGain: GainNode | null = null;
  let windFilter: BiquadFilterNode | null = null;
  let droneGain: GainNode | null = null;
  let chimeTimer: any = null;
  let isRunning = false;
  return {
    async start() {
      if (isRunning) return;
      ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      if (ctx.state === 'suspended') await ctx.resume();
      const now = ctx.currentTime;
      const bufferSize = ctx.sampleRate * 2;
      const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = noiseBuffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) output[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = noiseBuffer;
      noise.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.setValueAtTime(300, now);
      windFilter.Q.setValueAtTime(1.0, now);
      windGain = ctx.createGain();
      windGain.gain.setValueAtTime(0.001, now);
      windGain.gain.exponentialRampToValueAtTime(0.15, now + 1.5);
      noise.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ctx.destination);
      noise.start(now);
      droneGain = ctx.createGain();
      droneGain.gain.setValueAtTime(0.001, now);
      droneGain.gain.exponentialRampToValueAtTime(0.04, now + 2);
      droneGain.connect(ctx.destination);
      [146.83, 148.0].forEach(f => {
        const osc = ctx!.createOscillator();
        osc.frequency.setValueAtTime(f, now);
        osc.connect(droneGain!);
        osc.start(now);
      });
      const delay = ctx.createDelay();
      delay.delayTime.value = 0.35;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.3;
      delay.connect(feedback);
      feedback.connect(delay);
      delay.connect(ctx.destination);
      const notes = [293.66, 329.63, 392.0, 440.0, 587.33];
      const playChime = () => {
        if (!isRunning || !ctx) return;
        const t = ctx.currentTime;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(notes[Math.floor(Math.random() * notes.length)], t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(0.05, t + 0.05);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.0);
        osc.connect(g);
        g.connect(ctx.destination);
        g.connect(delay);
        osc.start(t);
        osc.stop(t + 2.1);
        chimeTimer = setTimeout(playChime, 3000 + Math.random() * 4000);
      };
      chimeTimer = setTimeout(playChime, 1000);
      isRunning = true;
    },
    stop() {
      if (!isRunning || !ctx) return;
      isRunning = false;
      if (chimeTimer) clearTimeout(chimeTimer);
      const now = ctx.currentTime;
      if (windGain) windGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
      if (droneGain) droneGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.5);
      // Close the context that is stopping; a quick restart builds its own.
      const old = ctx;
      ctx = null;
      setTimeout(() => void old.close(), 600);
    },
    setFlight(speed: number) {
      if (!isRunning || !ctx || !windFilter || !windGain) return;
      const now = ctx.currentTime;
      const s = Math.max(0, Math.min(1, speed));
      windFilter.frequency.setTargetAtTime(200 + s * 1200, now, 0.1);
      windGain.gain.setTargetAtTime(0.05 + s * 0.25, now, 0.1);
    }
  };
}
