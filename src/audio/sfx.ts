import type { Reality, SfxId } from '../types.ts';
import { ChiptuneSynth } from './synth.ts';

const f = ChiptuneSynth.midiToFreq;

/**
 * Synthesizes crisp retro chiptune sound effects for all 20 SfxId events.
 */
export function playRetroSfx(
  synth: ChiptuneSynth,
  ctx: AudioContext,
  dest: AudioNode,
  id: SfxId,
  reality: Reality
): void {
  const t = ctx.currentTime;

  switch (id) {
    case 'jump': {
      const base = reality === 'mario' ? 230 : 260;
      const top = reality === 'mario' ? 620 : 700;
      synth.playPulse(ctx, dest, t, base, 0.13, 0.24, 0.25, top);
      break;
    }

    case 'double_jump': {
      synth.playPulse(ctx, dest, t, 390, 0.06, 0.2, 0.125, 680);
      synth.playPulse(ctx, dest, t + 0.045, 580, 0.09, 0.22, 0.25, 920);
      break;
    }

    case 'shoot': {
      synth.playPulse(ctx, dest, t, 980, 0.085, 0.22, 0.125, 190);
      synth.playNoise(ctx, dest, t, 0.035, 0.14, 'highpass', 2400, 1.0);
      break;
    }

    case 'coin': {
      // Classic B5 -> E6 chime
      synth.playPulse(ctx, dest, t, f(83), 0.065, 0.24, 0.5);
      synth.playPulse(ctx, dest, t + 0.065, f(88), 0.22, 0.24, 0.5);
      break;
    }

    case 'star': {
      const notes = [72, 76, 79, 84, 88];
      notes.forEach((m, idx) => {
        synth.playPulse(ctx, dest, t + idx * 0.05, f(m), 0.14, 0.22, 0.25);
      });
      synth.playTriangle(ctx, dest, t, f(60), 0.25, 0.2, f(84));
      break;
    }

    case 'brick': {
      synth.playNoise(ctx, dest, t, 0.14, 0.34, 'bandpass', 900, 0.9, false, 280);
      synth.playTriangle(ctx, dest, t, 180, 0.11, 0.3, 60);
      break;
    }

    case 'bump': {
      synth.playTriangle(ctx, dest, t, 160, 0.08, 0.3, 72);
      synth.playPulse(ctx, dest, t, 140, 0.05, 0.16, 0.5, 85);
      break;
    }

    case 'powerup': {
      const arp = [60, 64, 67, 72, 64, 67, 72, 76, 79, 84];
      arp.forEach((m, idx) => {
        synth.playPulse(ctx, dest, t + idx * 0.042, f(m), 0.09, 0.22, 0.25);
      });
      break;
    }

    case 'stomp': {
      synth.playTriangle(ctx, dest, t, 280, 0.09, 0.32, 95);
      synth.playPulse(ctx, dest, t + 0.03, 520, 0.07, 0.18, 0.5, 210);
      break;
    }

    case 'flip': {
      // Reality-shift phase warp
      if (reality === 'iwanna') {
        synth.playPulse(ctx, dest, t, 640, 0.11, 0.24, 0.125, 220);
        synth.playPulse(ctx, dest, t + 0.02, 480, 0.12, 0.18, 0.25, 160);
        synth.playNoise(ctx, dest, t, 0.11, 0.2, 'bandpass', 2600, 2.2, true, 600);
      } else {
        synth.playPulse(ctx, dest, t, 240, 0.11, 0.24, 0.25, 760);
        synth.playPulse(ctx, dest, t + 0.02, 360, 0.12, 0.18, 0.5, 980);
        synth.playNoise(ctx, dest, t, 0.11, 0.18, 'bandpass', 700, 2.2, true, 3000);
      }
      break;
    }

    case 'save': {
      const notes = [76, 80, 83, 88];
      notes.forEach((m, idx) => {
        synth.playPulse(ctx, dest, t + idx * 0.04, f(m), 0.15, 0.22, 0.25);
      });
      break;
    }

    case 'trap': {
      // Sneaky IWBTG surprise sting
      synth.playPulse(ctx, dest, t, f(78), 0.055, 0.24, 0.125);
      synth.playPulse(ctx, dest, t + 0.055, f(84), 0.09, 0.26, 0.125, f(75));
      synth.playNoise(ctx, dest, t, 0.04, 0.16, 'highpass', 3200, 1.5);
      break;
    }

    case 'death': {
      // Crunchy pixel splat + classic descending slide
      synth.playNoise(ctx, dest, t, 0.16, 0.36, 'bandpass', 1100, 0.8, false, 220);
      synth.playPulse(ctx, dest, t + 0.03, 520, 0.12, 0.26, 0.5, 340);
      synth.playPulse(ctx, dest, t + 0.15, 330, 0.24, 0.24, 0.25, 110);
      synth.playTriangle(ctx, dest, t + 0.06, 260, 0.32, 0.3, 65);
      break;
    }

    case 'boss_hit': {
      synth.playNoise(ctx, dest, t, 0.14, 0.38, 'lowpass', 1400, 1.0, false, 240);
      synth.playPulse(ctx, dest, t, 340, 0.11, 0.26, 0.125, 110);
      synth.playTriangle(ctx, dest, t, 190, 0.13, 0.32, 70);
      break;
    }

    case 'boss_roar': {
      synth.playNoise(ctx, dest, t, 0.42, 0.34, 'bandpass', 480, 1.8, true, 160);
      synth.playPulse(ctx, dest, t, 175, 0.4, 0.26, 0.125, 72);
      synth.playPulse(ctx, dest, t + 0.03, 184, 0.38, 0.22, 0.25, 68);
      synth.playTriangle(ctx, dest, t, 120, 0.42, 0.35, 52);
      break;
    }

    case 'stage_clear': {
      const fanfare: Array<[number, number, number]> = [
        [67, 0.0, 0.09],
        [72, 0.09, 0.09],
        [76, 0.18, 0.09],
        [79, 0.27, 0.14],
        [76, 0.42, 0.09],
        [79, 0.52, 0.36],
      ];
      for (const [m, offset, dur] of fanfare) {
        synth.playPulse(ctx, dest, t + offset, f(m), dur, 0.24, 0.25);
        synth.playTriangle(ctx, dest, t + offset, f(m - 24), dur, 0.22);
      }
      break;
    }

    case 'rule_change': {
      const notes = [66, 70, 74, 78, 82, 86];
      notes.forEach((m, idx) => {
        synth.playPulse(ctx, dest, t + idx * 0.035, f(m), 0.08, 0.2, 0.125);
      });
      synth.playNoise(ctx, dest, t, 0.16, 0.15, 'bandpass', 1800, 2.5, true, 4200);
      break;
    }

    case 'spring': {
      synth.playTriangle(ctx, dest, t, 170, 0.22, 0.32, 680);
      synth.playPulse(ctx, dest, t + 0.02, 240, 0.2, 0.22, 0.5, 840);
      break;
    }

    case 'menu_move': {
      synth.playPulse(ctx, dest, t, 660, 0.032, 0.14, 0.25, 740);
      break;
    }

    case 'menu_select': {
      synth.playPulse(ctx, dest, t, 523.25, 0.055, 0.2, 0.25);
      synth.playPulse(ctx, dest, t + 0.055, 783.99, 0.11, 0.22, 0.25);
      break;
    }
  }
}
