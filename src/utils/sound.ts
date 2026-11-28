import type { RareComboType } from '../game/types';

class SoundSynth {
  private ctx: AudioContext | null = null;
  private muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setMuted(value: boolean) {
    this.muted = value;
  }

  isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.09,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  click() {
    this.playTone(540 + Math.random() * 40, 0.06, 'triangle', 0.06);
  }

  diceRoll() {
    [0, 0.06, 0.12, 0.19, 0.27].forEach((d, idx) => {
      this.playTone(220 + idx * 70 + Math.random() * 60, 0.055, 'square', 0.04, d);
    });
  }

  tokenHop(stepIndex = 0) {
    const pitch = 380 + (stepIndex % 6) * 32;
    this.playTone(pitch, 0.075, 'sine', 0.07);
  }

  cashGain() {
    this.playTone(587.33, 0.11, 'triangle', 0.09, 0);
    this.playTone(880, 0.18, 'triangle', 0.1, 0.08);
  }

  buyProperty() {
    this.playTone(523.25, 0.1, 'triangle', 0.09, 0);
    this.playTone(659.25, 0.1, 'triangle', 0.09, 0.07);
    this.playTone(1046.5, 0.22, 'sine', 0.1, 0.14);
  }

  alertSting() {
    this.playTone(260, 0.14, 'sawtooth', 0.06, 0);
    this.playTone(195, 0.22, 'sawtooth', 0.06, 0.11);
  }

  rareCombo(type: RareComboType) {
    if (type === 'double_six') {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        this.playTone(f, 0.22, 'triangle', 0.1, i * 0.065);
      });
    } else if (type === 'double_one') {
      [440, 554.37, 659.25, 880].forEach((f, i) => {
        this.playTone(f, 0.18, 'sine', 0.09, i * 0.07);
      });
    } else if (type === 'triple_double') {
      this.alertSting();
    } else {
      [493.88, 739.99, 987.77].forEach((f, i) => {
        this.playTone(f, 0.16, 'triangle', 0.08, i * 0.06);
      });
    }
  }

  victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.28, 'triangle', 0.11, idx * 0.09);
    });
  }
}

export const soundFX = new SoundSynth();
