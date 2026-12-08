import type { AudioTrack, Reality, SfxId } from '../types.ts';
import { playRetroSfx } from './sfx.ts';
import { ChiptuneSynth } from './synth.ts';
import { TRACKS, type DrumCell, type NoteCell, type StemPattern, type TrackData } from './tracks.ts';

const CROSSFADE_SEC = 0.06;
const LOOKAHEAD_MS = 25;
const SCHEDULE_AHEAD_SEC = 0.12;
const DEFAULT_BPM = 120;

export class SoundManager {
  private synth = new ChiptuneSynth();
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private marioBus: GainNode | null = null;
  private iwannaBus: GainNode | null = null;

  private currentTrack: AudioTrack = 'none';
  private reality: Reality = 'mario';
  private muted = false;
  private volume = 0.7;

  private schedulerTimer: number | null = null;
  private currentStep = 0;
  private nextStepTime = 0;

  private wallTrackStartSec = 0;
  private audioTrackStartCtxTime: number | null = null;
  private gesturesBound = false;
  private visibilityBound = false;

  constructor() {
    this.wallTrackStartSec = this.nowSec();
    this.bindGestureUnlock();
    this.bindVisibilityPause();
  }

  private nowSec(): number {
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
      return performance.now() / 1000;
    }
    return Date.now() / 1000;
  }

  private getAudioContextCtor(): (new () => AudioContext) | null {
    if (typeof window === 'undefined') return null;
    const win = window as unknown as {
      AudioContext?: new () => AudioContext;
      webkitAudioContext?: new () => AudioContext;
    };
    return win.AudioContext ?? win.webkitAudioContext ?? null;
  }

  private bindGestureUnlock(): void {
    if (this.gesturesBound || typeof window === 'undefined') return;
    this.gesturesBound = true;

    const onGesture = (): void => {
      this.unlock();
      if (this.ctx && this.ctx.state === 'running') {
        window.removeEventListener('pointerdown', onGesture, true);
        window.removeEventListener('keydown', onGesture, true);
        window.removeEventListener('touchstart', onGesture, true);
      }
    };

    try {
      window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
      window.addEventListener('keydown', onGesture, { capture: true, passive: true });
      window.addEventListener('touchstart', onGesture, { capture: true, passive: true });
    } catch {
      // Ignore in restricted environments
    }
  }

  private bindVisibilityPause(): void {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stopScheduler();
      } else if (this.currentTrack !== 'none' && this.ctx && this.ctx.state === 'running') {
        this.syncAudioClockFromWall();
        this.startScheduler();
      }
    });
  }

  private ensureGraph(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const Ctor = this.getAudioContextCtor();
    if (!Ctor) return null;

    try {
      const ctx = new Ctor();
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.setValueAtTime(-14, ctx.currentTime);
      compressor.knee.setValueAtTime(12, ctx.currentTime);
      compressor.ratio.setValueAtTime(6, ctx.currentTime);
      compressor.attack.setValueAtTime(0.003, ctx.currentTime);
      compressor.release.setValueAtTime(0.15, ctx.currentTime);

      const masterGain = ctx.createGain();
      masterGain.gain.setValueAtTime(this.muted ? 0 : this.volume, ctx.currentTime);

      const musicGain = ctx.createGain();
      musicGain.gain.setValueAtTime(0.45, ctx.currentTime);

      const sfxGain = ctx.createGain();
      sfxGain.gain.setValueAtTime(0.8, ctx.currentTime);

      const marioBus = ctx.createGain();
      marioBus.gain.setValueAtTime(this.reality === 'mario' ? 1 : 0, ctx.currentTime);

      const iwannaBus = ctx.createGain();
      iwannaBus.gain.setValueAtTime(this.reality === 'iwanna' ? 1 : 0, ctx.currentTime);

      marioBus.connect(musicGain);
      iwannaBus.connect(musicGain);
      musicGain.connect(compressor);
      sfxGain.connect(compressor);
      compressor.connect(masterGain);
      masterGain.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.sfxGain = sfxGain;
      this.marioBus = marioBus;
      this.iwannaBus = iwannaBus;
      return ctx;
    } catch {
      return null;
    }
  }

  public unlock(): void {
    const ctx = this.ensureGraph();
    if (!ctx) return;

    const syncAfterResume = (): void => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      this.syncAudioClockFromWall();
      if (this.currentTrack !== 'none' && this.schedulerTimer === null) {
        this.startScheduler();
      }
    };

    try {
      if (ctx.state === 'suspended') {
        const res = ctx.resume();
        if (res && typeof res.then === 'function') {
          res.then(syncAfterResume).catch(() => {});
        }
      } else if (ctx.state === 'running') {
        syncAfterResume();
      }
    } catch {
      // Ignore autoplay restriction errors
    }
  }

  private getActiveTrackData(): TrackData | null {
    if (this.currentTrack === 'none') return null;
    return TRACKS[this.currentTrack] ?? null;
  }

  private getBpm(): number {
    return this.getActiveTrackData()?.bpm ?? DEFAULT_BPM;
  }

  private getStepDuration(track: TrackData): number {
    return 60 / (track.bpm * track.stepsPerBeat);
  }

  private syncAudioClockFromWall(): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;

    const elapsedWall = Math.max(0, this.nowSec() - this.wallTrackStartSec);
    if (this.audioTrackStartCtxTime === null) {
      this.audioTrackStartCtxTime = ctx.currentTime - elapsedWall;
    }

    const track = this.getActiveTrackData();
    if (track) {
      const stepDur = this.getStepDuration(track);
      const elapsedAudio = Math.max(0, ctx.currentTime - this.audioTrackStartCtxTime);
      const stepIdx = Math.ceil(elapsedAudio / stepDur);
      this.currentStep = stepIdx;
      this.nextStepTime = this.audioTrackStartCtxTime + stepIdx * stepDur;
    }
  }

  public playTrack(track: AudioTrack): void {
    if (track === this.currentTrack) {
      if (track !== 'none' && this.schedulerTimer === null && this.ctx?.state === 'running') {
        this.startScheduler();
      }
      return;
    }

    this.currentTrack = track;
    this.wallTrackStartSec = this.nowSec();
    this.currentStep = 0;

    if (track === 'none') {
      this.stopScheduler();
      this.audioTrackStartCtxTime = null;
      return;
    }

    const ctx = this.ctx;
    if (ctx && ctx.state === 'running') {
      this.audioTrackStartCtxTime = ctx.currentTime + 0.02;
      this.nextStepTime = this.audioTrackStartCtxTime;
      this.startScheduler();
    } else {
      this.audioTrackStartCtxTime = null;
    }
  }

  public setReality(reality: Reality): void {
    if (this.reality === reality) return;
    this.reality = reality;

    const ctx = this.ctx;
    if (!ctx || !this.marioBus || !this.iwannaBus) return;

    try {
      const t = ctx.currentTime;
      const marioTarget = reality === 'mario' ? 1 : 0;
      const iwannaTarget = reality === 'iwanna' ? 1 : 0;

      const mGain = this.marioBus.gain;
      const iGain = this.iwannaBus.gain;

      mGain.cancelScheduledValues(t);
      iGain.cancelScheduledValues(t);
      mGain.setValueAtTime(mGain.value, t);
      iGain.setValueAtTime(iGain.value, t);
      mGain.linearRampToValueAtTime(marioTarget, t + CROSSFADE_SEC);
      iGain.linearRampToValueAtTime(iwannaTarget, t + CROSSFADE_SEC);
    } catch {
      // Ignore Web Audio errors
    }
  }

  public playSfx(id: SfxId): void {
    const ctx = this.ensureGraph();
    if (!ctx || !this.sfxGain) return;

    if (ctx.state === 'suspended') {
      this.unlock();
      return;
    }
    if (ctx.state !== 'running') return;
    if (this.muted || this.volume <= 0) return;

    try {
      playRetroSfx(this.synth, ctx, this.sfxGain, id, this.reality);
    } catch {
      // Ignore Web Audio errors
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMasterGain();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(v: number): void {
    if (!Number.isFinite(v)) return;
    this.volume = Math.max(0, Math.min(1, v));
    this.applyMasterGain();
  }

  public getVolume(): number {
    return this.volume;
  }

  private applyMasterGain(): void {
    if (!this.ctx || !this.masterGain) return;
    try {
      const t = this.ctx.currentTime;
      const target = this.muted ? 0 : this.volume;
      this.masterGain.gain.cancelScheduledValues(t);
      this.masterGain.gain.setValueAtTime(this.masterGain.gain.value, t);
      this.masterGain.gain.linearRampToValueAtTime(target, t + 0.015);
    } catch {
      // Ignore
    }
  }

  private getTotalBeats(): number {
    const beatDur = 60 / this.getBpm();
    let elapsed = 0;

    if (this.ctx && this.ctx.state === 'running' && this.audioTrackStartCtxTime !== null) {
      elapsed = Math.max(0, this.ctx.currentTime - this.audioTrackStartCtxTime);
    } else {
      elapsed = Math.max(0, this.nowSec() - this.wallTrackStartSec);
    }

    return elapsed / beatDur;
  }

  /** Returns normalized position within current beat in [0, 1). */
  public getBeatPhase(): number {
    const total = this.getTotalBeats();
    const frac = total - Math.floor(total);
    return Math.max(0, Math.min(0.999999, frac));
  }

  /** Returns zero-based integer beat index synced to the active track clock. */
  public getBeatIndex(): number {
    return Math.max(0, Math.floor(this.getTotalBeats()));
  }

  private startScheduler(): void {
    if (this.schedulerTimer !== null || typeof window === 'undefined') return;
    this.schedulerTick();
    this.schedulerTimer = window.setInterval(() => {
      this.schedulerTick();
    }, LOOKAHEAD_MS);
  }

  private stopScheduler(): void {
    if (this.schedulerTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  private schedulerTick(): void {
    const ctx = this.ctx;
    const track = this.getActiveTrackData();
    if (!ctx || ctx.state !== 'running' || !track) return;

    const stepDur = this.getStepDuration(track);

    // Prevent catch-up flood after tab backgrounding
    if (this.nextStepTime < ctx.currentTime - 0.2) {
      const stepsBehind = Math.floor((ctx.currentTime - this.nextStepTime) / stepDur);
      this.currentStep += stepsBehind;
      this.nextStepTime += stepsBehind * stepDur;
    }

    while (this.nextStepTime < ctx.currentTime + SCHEDULE_AHEAD_SEC) {
      this.scheduleStep(track, this.currentStep, this.nextStepTime, stepDur);
      this.nextStepTime += stepDur;
      this.currentStep++;
    }
  }

  private scheduleStep(track: TrackData, stepIndex: number, time: number, stepDur: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.marioBus || !this.iwannaBus) return;

    const idx = ((stepIndex % track.loopSteps) + track.loopSteps) % track.loopSteps;
    this.scheduleStemStep(ctx, this.marioBus, track.mario, idx, time, stepDur);
    this.scheduleStemStep(ctx, this.iwannaBus, track.iwanna, idx, time, stepDur);
  }

  private scheduleStemStep(
    ctx: AudioContext,
    dest: AudioNode,
    stem: StemPattern,
    idx: number,
    time: number,
    stepDur: number
  ): void {
    const p1 = stem.pulse1[idx];
    if (p1 !== null && p1 !== undefined) {
      this.scheduleNoteCell(ctx, dest, p1, time, stepDur, 'pulse', stem.pulse1Duty, 0.22);
    }

    const p2 = stem.pulse2[idx];
    if (p2 !== null && p2 !== undefined) {
      this.scheduleNoteCell(ctx, dest, p2, time, stepDur, 'pulse', stem.pulse2Duty, 0.14);
    }

    const tri = stem.triangle[idx];
    if (tri !== null && tri !== undefined) {
      this.scheduleNoteCell(ctx, dest, tri, time, stepDur, 'triangle', 0.5, 0.26);
    }

    const drum = stem.noise[idx];
    if (drum) {
      this.scheduleDrum(ctx, dest, drum, time);
    }
  }

  private scheduleNoteCell(
    ctx: AudioContext,
    dest: AudioNode,
    cell: NoteCell,
    time: number,
    stepDur: number,
    channel: 'pulse' | 'triangle',
    duty: 0.125 | 0.25 | 0.5 | 0.75,
    baseGain: number
  ): void {
    if (cell === null) return;
    const midi = typeof cell === 'number' ? cell : cell.note;
    if (!midi || midi <= 0) return;

    const len = typeof cell === 'number' ? 1 : cell.len ?? 1;
    const vel = typeof cell === 'number' ? 1 : cell.vel ?? 1;
    const slideMidi = typeof cell === 'number' ? undefined : cell.slide;

    const dur = Math.max(0.025, len * stepDur * 0.92);
    const freq = ChiptuneSynth.midiToFreq(midi);
    const slideFreq = slideMidi ? ChiptuneSynth.midiToFreq(slideMidi) : undefined;
    const gain = baseGain * vel;

    if (channel === 'pulse') {
      this.synth.playPulse(ctx, dest, time, freq, dur, gain, duty, slideFreq);
    } else {
      this.synth.playTriangle(ctx, dest, time, freq, dur, gain, slideFreq);
    }
  }

  private scheduleDrum(
    ctx: AudioContext,
    dest: AudioNode,
    drum: Exclude<DrumCell, null>,
    time: number
  ): void {
    switch (drum) {
      case 'k':
        this.synth.playTriangle(ctx, dest, time, 145, 0.085, 0.34, 42);
        break;
      case 's':
        this.synth.playNoise(ctx, dest, time, 0.11, 0.2, 'bandpass', 1900, 1.1, false, 900);
        this.synth.playTriangle(ctx, dest, time, 195, 0.045, 0.18, 95);
        break;
      case 'h':
        this.synth.playNoise(ctx, dest, time, 0.032, 0.08, 'highpass', 5800, 1.4, true);
        break;
      case 'o':
        this.synth.playNoise(ctx, dest, time, 0.13, 0.11, 'highpass', 4600, 1.0, true);
        break;
      case 'c':
        this.synth.playNoise(ctx, dest, time, 0.24, 0.17, 'highpass', 3200, 0.8, false);
        break;
    }
  }
}

export const sound = new SoundManager();
