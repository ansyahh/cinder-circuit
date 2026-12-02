// Cinder Circuit — generated sound: an engine hum and skid noise, both made with
// WebAudio oscillators and filtered noise. No audio files. Everything is lazy:
// creating the engine touches no browser API until the game actually starts.
export function createAudio() {
  const audio = {
    ctx: null, engineOsc: null, engineOsc2: null, engineGain: null,
    skidGain: null, skidSrc: null, enabled: true, started: false,

    /** Create the AudioContext on first user gesture; safe to call anywhere. */
    ensure() {
      if (this.started) return true;
      if (typeof window === 'undefined' || typeof window.AudioContext === 'undefined') return false;
      try {
        const AC = window.AudioContext;
        this.ctx = new AC();
        const ctx = this.ctx;
        this.engineGain = ctx.createGain();
        this.engineGain.gain.value = 0;
        this.engineGain.connect(ctx.destination);
        this.engineOsc = ctx.createOscillator();
        this.engineOsc.type = 'sawtooth';
        this.engineOsc.frequency.value = 55;
        this.engineOsc2 = ctx.createOscillator();
        this.engineOsc2.type = 'square';
        this.engineOsc2.frequency.value = 110;
        const osc2Gain = ctx.createGain();
        osc2Gain.gain.value = 0.35;
        this.engineOsc.connect(this.engineGain);
        this.engineOsc2.connect(osc2Gain);
        osc2Gain.connect(this.engineGain);
        this.engineOsc.start();
        this.engineOsc2.start();
        // Skid: a looped white-noise buffer through a band-pass filter.
        const len = ctx.sampleRate;
        const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
        this.skidSrc = ctx.createBufferSource();
        this.skidSrc.buffer = buffer;
        this.skidSrc.loop = true;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 900;
        filter.Q.value = 0.8;
        this.skidGain = ctx.createGain();
        this.skidGain.gain.value = 0;
        this.skidSrc.connect(filter);
        filter.connect(this.skidGain);
        this.skidGain.connect(ctx.destination);
        this.skidSrc.start();
        this.started = true;
        return true;
      } catch (err) {
        return false;
      }
    },

    /** Call every frame while racing: speedNorm 0..1, drifting true/false. */
    setEngine(speedNorm, drifting, throttle) {
      if (!this.started || !this.enabled) return;
      const t = this.ctx.currentTime;
      const freq = 52 + speedNorm * 165 + (throttle > 0 ? 8 : 0);
      this.engineOsc.frequency.setTargetAtTime(freq, t, 0.06);
      this.engineOsc2.frequency.setTargetAtTime(freq * 2.02, t, 0.06);
      this.engineGain.gain.setTargetAtTime(0.05 + speedNorm * 0.06, t, 0.1);
      this.skidGain.gain.setTargetAtTime(drifting ? 0.10 : 0, t, 0.08);
    },

    /** Short countdown / UI beep. */
    beep(freq, duration) {
      if (!this.ensure() || !this.enabled) return;
      const ctx = this.ctx;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.18, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + duration);
    },

    /** Two-note jingle for the results screen. */
    fanfare() {
      this.beep(523, 0.18);
      if (typeof window !== 'undefined') {
        window.setTimeout(() => this.beep(784, 0.35), 180);
      }
    },

    suspend() {
      if (this.ctx && this.ctx.state === 'running') this.ctx.suspend();
      if (this.engineGain) this.engineGain.gain.value = 0;
      if (this.skidGain) this.skidGain.gain.value = 0;
    },

    resume() {
      if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    },
  };
  return audio;
}
