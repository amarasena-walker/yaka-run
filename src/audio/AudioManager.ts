import { GameSettings } from '../types/game';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  private crowdBedGain: GainNode | null = null;
  private crowdFilter: BiquadFilterNode | null = null;
  private windBedGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;

  private initialized = false;
  private musicRunning = false;
  private musicStep = 0;
  private nextMusicTime = 0;
  private musicTimerId: number | null = null;
  private musicIntensity = 0.25;

  private settings: GameSettings;

  constructor(settings: GameSettings) {
    this.settings = settings;
  }

  public unlock(): void {
    if (!this.initialized) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.sfxGain = this.ctx.createGain();
      this.crowdGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      this.sfxGain.connect(this.masterGain);
      this.crowdGain.connect(this.masterGain);
      this.musicGain.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);

      this.setupAmbienceBeds();
      this.applySettings(this.settings);
      this.startMusicLoop();
      this.initialized = true;
    }

    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  private setupAmbienceBeds(): void {
    if (!this.ctx || !this.crowdGain || !this.sfxGain) return;

    // 2-second seamless filtered pink-ish noise buffer for crowd + wind
    const len = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      data[i] = (b0 + b1 + b2 + white * 0.08) * 0.5;
    }

    const crowdSrc = this.ctx.createBufferSource();
    crowdSrc.buffer = buffer;
    crowdSrc.loop = true;

    this.crowdFilter = this.ctx.createBiquadFilter();
    this.crowdFilter.type = 'bandpass';
    this.crowdFilter.frequency.value = 620;
    this.crowdFilter.Q.value = 0.7;

    this.crowdBedGain = this.ctx.createGain();
    this.crowdBedGain.gain.value = 0.14;

    crowdSrc.connect(this.crowdFilter);
    this.crowdFilter.connect(this.crowdBedGain);
    this.crowdBedGain.connect(this.crowdGain);
    crowdSrc.start();

    // Subtle stadium breeze
    const windSrc = this.ctx.createBufferSource();
    windSrc.buffer = buffer;
    windSrc.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'lowpass';
    this.windFilter.frequency.value = 340;

    this.windBedGain = this.ctx.createGain();
    this.windBedGain.gain.value = 0.05;

    windSrc.connect(this.windFilter);
    this.windFilter.connect(this.windBedGain);
    this.windBedGain.connect(this.sfxGain);
    windSrc.start();
  }

  public applySettings(settings: GameSettings): void {
    this.settings = settings;
    if (!this.ctx || !this.masterGain || !this.sfxGain || !this.crowdGain || !this.musicGain) return;
    const now = this.ctx.currentTime;
    const master = settings.muted ? 0 : settings.masterVolume;
    this.masterGain.gain.setTargetAtTime(master, now, 0.04);
    this.sfxGain.gain.setTargetAtTime(settings.sfxVolume, now, 0.04);
    this.crowdGain.gain.setTargetAtTime(settings.crowdVolume, now, 0.04);
    this.musicGain.gain.setTargetAtTime(settings.musicVolume, now, 0.04);
  }

  public setAmbienceState(crowdExcitement: number, windSpeed: number, musicIntensity: number): void {
    this.musicIntensity = musicIntensity;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;

    if (this.crowdBedGain && this.crowdFilter) {
      this.crowdBedGain.gain.setTargetAtTime(0.08 + crowdExcitement * 0.42, now, 0.15);
      this.crowdFilter.frequency.setTargetAtTime(480 + crowdExcitement * 760, now, 0.2);
    }
    if (this.windBedGain && this.windFilter) {
      const wNorm = Math.min(1, windSpeed / 8);
      this.windBedGain.gain.setTargetAtTime(0.02 + wNorm * 0.09, now, 0.25);
      this.windFilter.frequency.setTargetAtTime(240 + wNorm * 450, now, 0.25);
    }
  }

  public playFootstep(intensity: number): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;

    // Crisp rubber track thump + synthetic grit tap
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(115 + intensity * 45, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.065);

    gain.gain.setValueAtTime(0.07 + intensity * 0.13, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.075);

    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + 0.08);
  }

  public playCountdownTone(pitch: number, duration = 0.14): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch, now);
    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.sfxGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playStarterGun(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;

    // Sharp transient crack + stadium echo tail
    const len = Math.floor(this.ctx.sampleRate * 0.45);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const t = i / this.ctx.sampleRate;
      const env = Math.exp(-t * 18) + 0.22 * Math.exp(-Math.max(0, t - 0.12) * 8);
      data[i] = (Math.random() * 2 - 1) * env;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(3400, now);
    filter.frequency.exponentialRampToValueAtTime(500, now + 0.42);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.65, now);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.sfxGain);
    src.start(now);
  }

  public playFalseStartBuzzer(): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const now = this.ctx.currentTime;
    for (let i = 0; i < 2; i++) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(175, now + i * 0.18);
      gain.gain.setValueAtTime(0.24, now + i * 0.18);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.18 + 0.15);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now + i * 0.18);
      osc.stop(now + i * 0.18 + 0.16);
    }
  }

  public playFinishFanfare(won: boolean): void {
    if (!this.ctx || !this.sfxGain || this.settings.muted) return;
    const notes = won ? [523.25, 659.25, 783.99, 1046.5] : [440, 523.25, 659.25];
    const now = this.ctx.currentTime;
    notes.forEach((freq, idx) => {
      if (!this.ctx || !this.sfxGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.11;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.18, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.42);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(t);
      osc.stop(t + 0.44);
    });
  }

  private startMusicLoop(): void {
    if (this.musicRunning || !this.ctx) return;
    this.musicRunning = true;
    this.nextMusicTime = this.ctx.currentTime + 0.1;

    const scheduleStep = () => {
      if (!this.ctx || !this.musicGain) return;
      // Authentic Sri Lankan 6/8 Papare & Geta-Bera stadium groove (~136 BPM compound feel)
      const stepDur = 0.11; // 12-step 6/8 bar = 1.32s per bar

      while (this.nextMusicTime < this.ctx.currentTime + 0.22) {
        this.triggerSriLankanPapareStep(this.musicStep, this.nextMusicTime);
        this.musicStep = (this.musicStep + 1) % 48; // 4-bar celebratory stadium phrase
        this.nextMusicTime += stepDur;
      }
      this.musicTimerId = window.setTimeout(scheduleStep, 45);
    };
    scheduleStep();
  }

  private triggerSriLankanPapareStep(step: number, time: number): void {
    if (!this.ctx || !this.musicGain || this.settings.muted) return;

    const bar = Math.floor(step / 12); // 0..3
    const beat = step % 12; // 12 subdivisions in 6/8 Sri Lankan Baila/Papare meter

    // 1. Traditional Dhol / Geta-Bera low resonant drum (DUM-du-dum-DUM)
    if (beat === 0 || beat === 4 || beat === 6 || beat === 10) {
      const bera = this.ctx.createOscillator();
      const bGain = this.ctx.createGain();
      bera.type = 'sine';
      const accent = beat === 0 || beat === 6 ? 1.0 : 0.72;
      bera.frequency.setValueAtTime(beat === 0 ? 132 : 112, time);
      bera.frequency.exponentialRampToValueAtTime(52, time + 0.13);
      bGain.gain.setValueAtTime((0.12 + this.musicIntensity * 0.1) * accent, time);
      bGain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);
      bera.connect(bGain);
      bGain.connect(this.musicGain);
      bera.start(time);
      bera.stop(time + 0.15);
    }

    // 2. Crisp Bera / Rabana syncopated rim & hand-clap groove
    if (beat === 2 || beat === 5 || beat === 8 || beat === 11) {
      const len = Math.floor(this.ctx.sampleRate * 0.055);
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) {
        d[i] = (Math.random() * 2 - 1) * Math.exp((-i / len) * 6);
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buf;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = beat === 5 || beat === 11 ? 2100 : 1450;
      bp.Q.value = 1.4;
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.045 + this.musicIntensity * 0.045, time);
      noise.connect(bp);
      bp.connect(nGain);
      nGain.connect(this.musicGain);
      noise.start(time);
    }

    // 3. Bouncing Baila Bassline (D Major -> G -> A -> D)
    const barRoots = [73.42, 98.0, 110.0, 73.42]; // D2, G2, A2, D2
    const bassFreq = barRoots[bar];
    if (beat === 0 || beat === 3 || beat === 6 || beat === 9) {
      const bass = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      bass.type = 'triangle';
      const note = beat === 9 ? bassFreq * 1.5 : bassFreq;
      bass.frequency.setValueAtTime(note, time);
      flt.type = 'lowpass';
      flt.frequency.value = 380 + this.musicIntensity * 320;
      g.gain.setValueAtTime(0.095, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + 0.22);
      bass.connect(flt);
      flt.connect(g);
      g.connect(this.musicGain);
      bass.start(time);
      bass.stop(time + 0.24);
    }

    // 4. Uplifting Papare Brass Horn Melody (Sri Lankan stadium carnival spirit!)
    // 4-bar call-and-response melody in D Major (0 = rest)
    const melody4Bars: number[][] = [
      [587.33, 0, 659.25, 739.99, 0, 880.0, 739.99, 0, 659.25, 587.33, 0, 0],
      [783.99, 0, 880.0, 987.77, 0, 880.0, 783.99, 0, 739.99, 659.25, 0, 0],
      [880.0, 0, 987.77, 1174.66, 0, 987.77, 880.0, 0, 783.99, 739.99, 0, 659.25],
      [587.33, 0, 739.99, 880.0, 0, 1174.66, 880.0, 0, 739.99, 587.33, 0, 0],
    ];
    const hornFreq = melody4Bars[bar][beat];
    if (hornFreq > 0 && this.musicIntensity > 0.22) {
      const horn1 = this.ctx.createOscillator();
      const horn2 = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const hGain = this.ctx.createGain();
      horn1.type = 'sawtooth';
      horn2.type = 'triangle';
      horn1.frequency.setValueAtTime(hornFreq, time);
      horn2.frequency.setValueAtTime(hornFreq * 0.5, time); // warm brass octave body

      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(1400 + this.musicIntensity * 1400, time);

      const level = 0.038 + this.musicIntensity * 0.032;
      hGain.gain.setValueAtTime(0.001, time);
      hGain.gain.linearRampToValueAtTime(level, time + 0.02);
      hGain.gain.exponentialRampToValueAtTime(0.001, time + 0.2);

      horn1.connect(flt);
      horn2.connect(flt);
      flt.connect(hGain);
      hGain.connect(this.musicGain);
      horn1.start(time);
      horn2.start(time);
      horn1.stop(time + 0.21);
      horn2.stop(time + 0.21);
    }
  }

  public destroy(): void {
    if (this.musicTimerId !== null) {
      window.clearTimeout(this.musicTimerId);
    }
    if (this.ctx) {
      void this.ctx.close();
    }
  }
}
