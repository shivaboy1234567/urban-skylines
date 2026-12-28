/** Zero-dependency procedural Web Audio synthesizer for Urban Skylines feedback */

class CityAudio {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    endFreq: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    delay = 0,
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  click() {
    this.playTone(540, 420, 0.05, 'triangle', 0.04);
  }

  buildRoad() {
    this.playTone(180, 90, 0.14, 'triangle', 0.09);
    this.playTone(320, 480, 0.09, 'sine', 0.05, 0.03);
  }

  paintZone() {
    const pitch = 420 + (Math.random() - 0.5) * 60;
    this.playTone(pitch, pitch * 1.18, 0.08, 'sine', 0.045);
  }

  placeFacility() {
    this.playTone(220, 290, 0.14, 'triangle', 0.08);
    this.playTone(440, 660, 0.18, 'sine', 0.06, 0.06);
  }

  demolish() {
    this.playTone(160, 62, 0.18, 'sawtooth', 0.06);
  }

  error() {
    this.playTone(210, 160, 0.14, 'square', 0.035);
  }

  milestone() {
    this.playTone(392, 392, 0.22, 'triangle', 0.06, 0);
    this.playTone(494, 494, 0.24, 'triangle', 0.06, 0.1);
    this.playTone(587, 587, 0.34, 'triangle', 0.07, 0.2);
  }
}

export const cityAudio = new CityAudio();
