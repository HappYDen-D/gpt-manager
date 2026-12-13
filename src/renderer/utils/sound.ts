/**
 * Tactile Web Audio synthesizer for ERIS Switchboard.
 * Zero external assets, instant latency, respects settings.soundEnabled & soundVolume.
 */
class SwitchboardSound {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.45;
  private lastHoverAt = 0;

  configure(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  private getCtx(): AudioContext | null {
    if (!this.enabled || this.volume <= 0.01) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  playHover(): void {
    const nowMs = performance.now();
    if (nowMs - this.lastHoverAt < 55) return;
    this.lastHoverAt = nowMs;

    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1180, t);
    osc.frequency.exponentialRampToValueAtTime(760, t + 0.022);
    gain.gain.setValueAtTime(0.035 * this.volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.024);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.026);
  }

  playClick(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, t);
    osc.frequency.exponentialRampToValueAtTime(210, t + 0.045);
    gain.gain.setValueAtTime(0.11 * this.volume, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.048);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.05);
  }

  playSwitch(overdrive = false): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime;

    // 1. Heavy mechanical relay snap
    const snap = ctx.createOscillator();
    const snapGain = ctx.createGain();
    snap.type = 'sawtooth';
    snap.frequency.setValueAtTime(190, t);
    snap.frequency.exponentialRampToValueAtTime(62, t + 0.06);
    snapGain.gain.setValueAtTime(0.16 * this.volume, t);
    snapGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.065);
    snap.connect(snapGain).connect(ctx.destination);
    snap.start(t);
    snap.stop(t + 0.07);

    // 2. Electric power-up lock chord
    const notes = overdrive ? [440, 659.25, 880, 1174.66] : [392, 587.33, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const start = t + 0.04 + i * 0.035;
      osc.type = i === notes.length - 1 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.03, start + 0.16);
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.095 * this.volume, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
      osc.connect(g).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }

  playScan(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(680, t);
    osc.frequency.exponentialRampToValueAtTime(1240, t + 0.12);
    g.gain.setValueAtTime(0.065 * this.volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.15);
  }

  playPoke(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    [660, 880].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      const start = t + idx * 0.055;
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      g.gain.setValueAtTime(0.08 * this.volume, start);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
      osc.connect(g).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.1);
    });
  }

  playWarn(): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(300, t);
    osc.frequency.linearRampToValueAtTime(210, t + 0.14);
    g.gain.setValueAtTime(0.07 * this.volume, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.17);
  }
}

export const sfx = new SwitchboardSound();
