export type DutyCycle = 0.125 | 0.25 | 0.5 | 0.75;
export type NoiseFilterType = 'lowpass' | 'bandpass' | 'highpass';

/**
 * Pure Web Audio API 4-channel retro chiptune synthesizer primitives
 * (2 pulse waves with selectable duty cycle, triangle bass, filtered noise).
 */
export class ChiptuneSynth {
  private pulseWaves = new Map<DutyCycle, PeriodicWave>();
  private noiseBuffer: AudioBuffer | null = null;
  private metallicBuffer: AudioBuffer | null = null;
  private boundCtx: AudioContext | null = null;

  /** Converts a MIDI note number to frequency in Hz (A4 = 69 = 440 Hz). */
  public static midiToFreq(midi: number): number {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  private ensureContextAssets(ctx: AudioContext): void {
    if (this.boundCtx === ctx) return;
    this.boundCtx = ctx;
    this.pulseWaves.clear();
    this.noiseBuffer = null;
    this.metallicBuffer = null;
  }

  private getPulseWave(ctx: AudioContext, duty: DutyCycle): PeriodicWave | null {
    this.ensureContextAssets(ctx);
    const cached = this.pulseWaves.get(duty);
    if (cached) return cached;

    try {
      const harmonics = 32;
      const real = new Float32Array(harmonics + 1);
      const imag = new Float32Array(harmonics + 1);
      for (let n = 1; n <= harmonics; n++) {
        // Fourier series for pulse wave with duty cycle d:
        // a_n = (2 / (n * pi)) * sin(n * pi * d)
        real[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty);
        imag[n] = 0;
      }
      const wave = ctx.createPeriodicWave(real, imag, { disableNormalization: false });
      this.pulseWaves.set(duty, wave);
      return wave;
    } catch {
      return null;
    }
  }

  private getNoiseBuffer(ctx: AudioContext, metallic = false): AudioBuffer | null {
    this.ensureContextAssets(ctx);
    if (metallic && this.metallicBuffer) return this.metallicBuffer;
    if (!metallic && this.noiseBuffer) return this.noiseBuffer;

    try {
      const sampleRate = ctx.sampleRate || 44100;
      if (metallic) {
        // Short LFSR-like stepped buffer for crisp retro metallic percussion
        const len = Math.max(256, Math.floor(sampleRate * 0.08));
        const buf = ctx.createBuffer(1, len, sampleRate);
        const data = buf.getChannelData(0);
        let lfsr = 0x7fff;
        const hold = Math.max(1, Math.floor(sampleRate / 11025));
        let val = 1;
        for (let i = 0; i < len; i++) {
          if (i % hold === 0) {
            const bit = ((lfsr >> 0) ^ (lfsr >> 6)) & 1;
            lfsr = (lfsr >> 1) | (bit << 14);
            val = (lfsr & 1) === 1 ? 0.85 : -0.85;
          }
          data[i] = val;
        }
        this.metallicBuffer = buf;
        return buf;
      }

      const len = Math.max(1024, Math.floor(sampleRate * 1.2));
      const buf = ctx.createBuffer(1, len, sampleRate);
      const data = buf.getChannelData(0);
      // Simple deterministic PRNG for consistent noise character across runs
      let seed = 0x1337beef;
      for (let i = 0; i < len; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        data[i] = (seed / 0xffffffff) * 2 - 1;
      }
      this.noiseBuffer = buf;
      return buf;
    } catch {
      return null;
    }
  }

  public playPulse(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    freq: number,
    duration: number,
    gainLevel: number,
    duty: DutyCycle = 0.25,
    slideToFreq?: number,
    attack = 0.004
  ): void {
    if (freq <= 0 || duration <= 0 || gainLevel <= 0) return;
    try {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const wave = this.getPulseWave(ctx, duty);
      if (wave) {
        osc.setPeriodicWave(wave);
      } else {
        osc.type = 'square';
      }

      osc.frequency.setValueAtTime(freq, time);
      if (slideToFreq !== undefined && slideToFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(20, slideToFreq),
          time + duration
        );
      }

      const peak = Math.min(0.6, gainLevel);
      const atkEnd = time + Math.min(attack, duration * 0.4);
      const relStart = Math.max(atkEnd, time + duration * 0.72);
      const end = time + duration;

      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(peak, atkEnd);
      env.gain.setValueAtTime(peak * 0.88, relStart);
      env.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(env);
      env.connect(dest);
      osc.start(time);
      osc.stop(end + 0.015);
    } catch {
      // Ignore Web Audio errors when context is closed/unavailable
    }
  }

  public playTriangle(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    freq: number,
    duration: number,
    gainLevel: number,
    slideToFreq?: number
  ): void {
    if (freq <= 0 || duration <= 0 || gainLevel <= 0) return;
    try {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, time);
      if (slideToFreq !== undefined && slideToFreq > 0) {
        osc.frequency.exponentialRampToValueAtTime(
          Math.max(20, slideToFreq),
          time + duration
        );
      }

      const peak = Math.min(0.7, gainLevel);
      const atkEnd = time + Math.min(0.005, duration * 0.25);
      const relStart = Math.max(atkEnd, time + duration * 0.8);
      const end = time + duration;

      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(peak, atkEnd);
      env.gain.setValueAtTime(peak, relStart);
      env.gain.exponentialRampToValueAtTime(0.0001, end);

      osc.connect(env);
      env.connect(dest);
      osc.start(time);
      osc.stop(end + 0.015);
    } catch {
      // Ignore Web Audio errors
    }
  }

  public playNoise(
    ctx: AudioContext,
    dest: AudioNode,
    time: number,
    duration: number,
    gainLevel: number,
    filterType: NoiseFilterType = 'bandpass',
    filterFreq = 1800,
    filterQ = 1.2,
    metallic = false,
    filterEndFreq?: number
  ): void {
    if (duration <= 0 || gainLevel <= 0) return;
    const buffer = this.getNoiseBuffer(ctx, metallic);
    if (!buffer) return;

    try {
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = filterType;
      filter.frequency.setValueAtTime(Math.max(40, filterFreq), time);
      filter.Q.setValueAtTime(filterQ, time);
      if (filterEndFreq !== undefined && filterEndFreq > 0) {
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(40, filterEndFreq),
          time + duration
        );
      }

      const env = ctx.createGain();
      const peak = Math.min(0.65, gainLevel);
      const end = time + duration;
      env.gain.setValueAtTime(0.0001, time);
      env.gain.linearRampToValueAtTime(peak, time + Math.min(0.003, duration * 0.2));
      env.gain.exponentialRampToValueAtTime(0.0001, end);

      src.connect(filter);
      filter.connect(env);
      env.connect(dest);
      src.start(time);
      src.stop(end + 0.015);
    } catch {
      // Ignore Web Audio errors
    }
  }
}
