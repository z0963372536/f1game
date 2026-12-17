import type { TelemetryState } from '../types';

export class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private osc1: OscillatorNode | null = null;
  private osc2: OscillatorNode | null = null;
  private osc3: OscillatorNode | null = null;
  private noiseGain: GainNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private brakeGain: GainNode | null = null;
  private brakeFilter: BiquadFilterNode | null = null;
  private brakeSquealOsc: OscillatorNode | null = null;
  private brakeSquealGain: GainNode | null = null;
  private muted = false;
  private initialized = false;

  public init() {
    if (this.initialized) {
      if (this.ctx?.state === 'suspended') {
        void this.ctx.resume();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.42;
    this.masterGain.connect(this.ctx.destination);

    // Engine Synth
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 600;
    this.engineFilter.Q.value = 3.2;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0.22;

    this.osc1 = this.ctx.createOscillator();
    this.osc1.type = 'sawtooth';
    this.osc1.frequency.value = 95;

    this.osc2 = this.ctx.createOscillator();
    this.osc2.type = 'triangle';
    this.osc2.frequency.value = 190;

    this.osc3 = this.ctx.createOscillator();
    this.osc3.type = 'sawtooth';
    this.osc3.frequency.value = 285;

    const g1 = this.ctx.createGain();
    g1.gain.value = 0.45;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.35;
    const g3 = this.ctx.createGain();
    g3.gain.value = 0.2;

    this.osc1.connect(g1).connect(this.engineFilter);
    this.osc2.connect(g2).connect(this.engineFilter);
    this.osc3.connect(g3).connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain).connect(this.masterGain);

    this.osc1.start();
    this.osc2.start();
    this.osc3.start();

    // Road / Curb / Gravel Noise
    const bufferSize = this.ctx.sampleRate * 1.5;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noiseSrc = this.ctx.createBufferSource();
    noiseSrc.buffer = noiseBuffer;
    noiseSrc.loop = true;

    this.noiseFilter = this.ctx.createBiquadFilter();
    this.noiseFilter.type = 'bandpass';
    this.noiseFilter.frequency.value = 220;
    this.noiseFilter.Q.value = 1.5;

    this.noiseGain = this.ctx.createGain();
    this.noiseGain.gain.value = 0;

    noiseSrc.connect(this.noiseFilter).connect(this.noiseGain).connect(this.masterGain);
    noiseSrc.start();

    // Carbon-ceramic brake pad friction & subtle cornering tire scrub
    const brakeNoiseSrc = this.ctx.createBufferSource();
    brakeNoiseSrc.buffer = noiseBuffer;
    brakeNoiseSrc.loop = true;

    this.brakeFilter = this.ctx.createBiquadFilter();
    this.brakeFilter.type = 'bandpass';
    this.brakeFilter.frequency.value = 1650;
    this.brakeFilter.Q.value = 4.2;

    this.brakeGain = this.ctx.createGain();
    this.brakeGain.gain.value = 0;

    brakeNoiseSrc.connect(this.brakeFilter).connect(this.brakeGain).connect(this.masterGain);
    brakeNoiseSrc.start();

    // Subtle high-frequency carbon brake bite
    this.brakeSquealOsc = this.ctx.createOscillator();
    this.brakeSquealOsc.type = 'sine';
    this.brakeSquealOsc.frequency.value = 2150;
    this.brakeSquealGain = this.ctx.createGain();
    this.brakeSquealGain.gain.value = 0;
    this.brakeSquealOsc.connect(this.brakeSquealGain).connect(this.masterGain);
    this.brakeSquealOsc.start();

    this.initialized = true;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.42, this.ctx.currentTime, 0.04);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public playLightBeep(isGo = false) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = isGo ? 880 : 440;
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGo ? 0.42 : 0.18));
    osc.connect(gain).connect(this.masterGain);
    osc.start(now);
    osc.stop(now + (isGo ? 0.45 : 0.2));
  }

  public playMedalFanfare(tier: 'gold' | 'silver' | 'bronze') {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const notes =
      tier === 'gold'
        ? [523.25, 659.25, 783.99, 1046.5]
        : tier === 'silver'
          ? [493.88, 622.25, 739.99]
          : [440, 554.37, 659.25];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const osc = this.ctx!.createOscillator();
      const gain = this.ctx!.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.2, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.34);
      osc.connect(gain).connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.36);
    });
  }

  public playCollision(intensity: number) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const amp = Math.min(0.65, 0.22 + intensity * 0.42);

    // 1. Low-frequency impact thud
    const thudOsc = this.ctx.createOscillator();
    const thudGain = this.ctx.createGain();
    thudOsc.type = 'triangle';
    thudOsc.frequency.setValueAtTime(110 + intensity * 40, now);
    thudOsc.frequency.exponentialRampToValueAtTime(32, now + 0.16);
    thudGain.gain.setValueAtTime(amp, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    thudOsc.connect(thudGain).connect(this.masterGain);
    thudOsc.start(now);
    thudOsc.stop(now + 0.2);

    // 2. Metallic / carbon barrier scrape burst
    const dur = 0.18 + intensity * 0.12;
    const bufLen = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, bufLen, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 650 + intensity * 450;
    filter.Q.value = 1.2;

    const nGain = this.ctx.createGain();
    nGain.gain.setValueAtTime(amp * 0.65, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    noise.connect(filter).connect(nGain).connect(this.masterGain);
    noise.start(now);
  }

  public update(t: TelemetryState) {
    if (!this.initialized || !this.ctx || !this.osc1 || !this.osc2 || !this.osc3 || !this.engineFilter || !this.engineGain || !this.noiseGain || !this.noiseFilter) {
      return;
    }

    const now = this.ctx.currentTime;
    const rpmNorm = Math.max(0, Math.min(1, t.rpm / t.maxRpm));
    const baseFreq = 68 + rpmNorm * 245;

    this.osc1.frequency.setTargetAtTime(baseFreq, now, 0.03);
    this.osc2.frequency.setTargetAtTime(baseFreq * 2.01, now, 0.03);
    this.osc3.frequency.setTargetAtTime(baseFreq * 3.03, now, 0.03);

    const filterFreq = 360 + rpmNorm * 1850 + t.throttle * 650;
    this.engineFilter.frequency.setTargetAtTime(filterFreq, now, 0.04);
    this.engineGain.gain.setTargetAtTime(0.16 + t.throttle * 0.14 + rpmNorm * 0.08, now, 0.04);

    // Curb rumble / off-track gravel / high-speed wind
    let noiseLevel = Math.min(0.09, (t.speedKmh / 330) * 0.06);
    let noiseHz = 420;
    if (t.onCurb && t.speedKmh > 25) {
      noiseLevel = 0.22;
      noiseHz = 115;
    } else if (t.offTrack && t.speedKmh > 15) {
      noiseLevel = 0.26;
      noiseHz = 280;
    } else if (Math.abs(t.lateralG) > 2.2 && t.speedKmh > 70) {
      noiseLevel = 0.14;
      noiseHz = 980;
    }

    this.noiseFilter.frequency.setTargetAtTime(noiseHz, now, 0.05);
    this.noiseGain.gain.setTargetAtTime(noiseLevel, now, 0.04);

    // Subtle brake pad friction & cornering tire scrub
    if (this.brakeGain && this.brakeFilter && this.brakeSquealOsc && this.brakeSquealGain) {
      const speedFactor = Math.min(1, t.speedKmh / 150);
      const brakeLoad = t.brake > 0.1 && t.speedKmh > 20 ? t.brake * speedFactor : 0;
      const cornerScrub =
        Math.abs(t.lateralG) > 1.7 && t.speedKmh > 60
          ? Math.min(0.45, ((Math.abs(t.lateralG) - 1.7) / 2.2) * 0.45)
          : 0;
      const totalBrakeAudio = Math.min(1, brakeLoad + cornerScrub);

      this.brakeFilter.frequency.setTargetAtTime(1350 + speedFactor * 750, now, 0.05);
      this.brakeGain.gain.setTargetAtTime(totalBrakeAudio * 0.085, now, 0.04);
      this.brakeSquealOsc.frequency.setTargetAtTime(1950 + speedFactor * 420, now, 0.06);
      this.brakeSquealGain.gain.setTargetAtTime(brakeLoad * 0.016, now, 0.05);
    }
  }
}
