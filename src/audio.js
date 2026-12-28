// Procedural Web Audio API synthesizer for tactile brass & observatory sounds

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  playTone(freq, duration, type = 'sine', gainVal = 0.12, slideTo = null) {
    if (this.muted) return;
    this.ensureContext();
    if (!this.ctx) return;

    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playPlace() {
    // Tactile brass clink
    this.playTone(520, 0.12, 'triangle', 0.14, 340);
    setTimeout(() => this.playTone(880, 0.09, 'sine', 0.07), 25);
  }

  playRemove() {
    this.playTone(360, 0.1, 'sine', 0.1, 240);
  }

  playPropClick() {
    this.playTone(640, 0.18, 'sine', 0.08, 960);
  }

  playAlignTick(progress) {
    const freq = 440 + progress * 320;
    this.playTone(freq, 0.08, 'sine', 0.05);
  }

  playVictory() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.45, 'triangle', 0.12), idx * 110);
    });
  }
}

export const sound = new SoundEngine();
