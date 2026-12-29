export type SurfaceType = 'wood' | 'concrete' | 'dock';

export class HorrorAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private musicEnabled = true;
  private started = false;
  private dripTimer = 0;
  private breatheTimer = 0;
  private heartbeatTimer = 0;

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(m: boolean): void {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.04);
    }
  }

  setMusicEnabled(enabled: boolean): void {
    this.musicEnabled = enabled;
    if (this.ambientGain && this.ctx) {
      this.ambientGain.gain.setTargetAtTime(enabled ? 0.22 : 0.0, this.ctx.currentTime, 0.12);
    }
  }

  unlock(): void {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.85;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.createNoiseBuffer(this.ctx);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.started) {
      this.started = true;
      this.startAmbientDrone();
    }
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.85, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2.5;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private startAmbientDrone(): void {
    if (!this.ctx || !this.masterGain) return;
    const ctx = this.ctx;
    this.ambientGain = ctx.createGain();
    this.ambientGain.gain.value = this.musicEnabled ? 0.22 : 0.0;
    this.ambientGain.connect(this.masterGain);

    // Deep dark subterranean sub-drone
    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 36.5;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 54.8;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 115;
    lp.Q.value = 3.2;

    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 42;
    lfo.connect(lfoGain);
    lfoGain.connect(lp.frequency);

    const droneMix = ctx.createGain();
    droneMix.gain.value = 0.34;
    osc1.connect(lp);
    osc2.connect(lp);
    lp.connect(droneMix);
    droneMix.connect(this.ambientGain);
    osc1.start();
    osc2.start();
    lfo.start();

    // Eerie draft / wind hiss through hallway cracks
    if (this.noiseBuffer) {
      const wind = ctx.createBufferSource();
      wind.buffer = this.noiseBuffer;
      wind.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 310;
      bp.Q.value = 1.6;
      const windGain = ctx.createGain();
      windGain.gain.value = 0.14;
      wind.connect(bp);
      bp.connect(windGain);
      windGain.connect(this.ambientGain);
      wind.start();
    }
  }

  updateAtmosphere(dt: number, grannyDist: number, grannyActive: boolean, inSewer: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;

    // Water drips in hallway & sewer
    this.dripTimer -= dt;
    if (this.dripTimer <= 0) {
      this.dripTimer = inSewer ? 1.4 + Math.random() * 2.1 : 3.2 + Math.random() * 4.5;
      this.playDrip(inSewer ? 0.16 : 0.08);
    }

    // Proximity heartbeat & Granny guttural breathing
    if (grannyActive && grannyDist < 16) {
      const intensity = Math.max(0, 1 - grannyDist / 16);
      const beatInterval = 0.98 - intensity * 0.6;
      this.heartbeatTimer -= dt;
      if (this.heartbeatTimer <= 0) {
        this.heartbeatTimer = Math.max(0.32, beatInterval);
        this.playHeartbeat(0.18 + intensity * 0.42);
      }

      if (grannyDist < 11) {
        this.breatheTimer -= dt;
        if (this.breatheTimer <= 0) {
          this.breatheTimer = 1.3 + Math.random() * 0.9;
          this.playGrannyRasp(Math.max(0.06, (1 - grannyDist / 11) * 0.36));
        }
      }
    }
  }

  playFootstep(surface: SurfaceType, sprinting: boolean, crouching: boolean): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const vol = crouching ? 0.14 : sprinting ? 0.44 : 0.27;

    // Heel thud
    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    const baseFreq = surface === 'concrete' ? 125 : surface === 'dock' ? 92 : 82;
    thud.frequency.setValueAtTime(baseFreq * (0.92 + Math.random() * 0.18), now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.09);
    const thudGain = this.ctx.createGain();
    thudGain.gain.setValueAtTime(vol * 0.9, now);
    thudGain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    thud.connect(thudGain);
    thudGain.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.11);

    // Filtered noise scrape/slap
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value =
      surface === 'concrete'
        ? 980 + Math.random() * 320
        : surface === 'dock'
          ? 520 + Math.random() * 200
          : 440 + Math.random() * 260;
    filter.Q.value = surface === 'concrete' ? 2.2 : 1.3;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(vol * 0.55, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    src.connect(filter);
    filter.connect(ng);
    ng.connect(this.masterGain);
    src.start(now, Math.random() * 1.2, 0.11);

    // Occasional old wood floorboard creak
    if (surface === 'wood' && Math.random() < 0.28) {
      const creak = this.ctx.createOscillator();
      creak.type = 'sawtooth';
      const cf = 180 + Math.random() * 90;
      creak.frequency.setValueAtTime(cf, now + 0.02);
      creak.frequency.linearRampToValueAtTime(cf * 0.78, now + 0.22);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 680;
      bp.Q.value = 6.5;
      const cg = this.ctx.createGain();
      cg.gain.setValueAtTime(0.001, now + 0.02);
      cg.gain.linearRampToValueAtTime(vol * 0.18, now + 0.06);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      creak.connect(bp);
      bp.connect(cg);
      cg.connect(this.masterGain);
      creak.start(now + 0.02);
      creak.stop(now + 0.25);
    }
  }

  playSpiderScuttle(distance: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted || distance > 18) return;
    const vol = Math.max(0.03, (1 - distance / 18) * 0.22);
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1650 + Math.random() * 800;
    bp.Q.value = 4.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.055);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 1.6, 0.06);
  }

  playShotgun(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // 1. Massive low-end punch
    const sub = this.ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(140, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.26);
    const subG = this.ctx.createGain();
    subG.gain.setValueAtTime(0.95, now);
    subG.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
    sub.connect(subG);
    subG.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.3);

    // 2. Crisp blast crack
    const crack = this.ctx.createBufferSource();
    crack.buffer = this.noiseBuffer;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(5200, now);
    lp.frequency.exponentialRampToValueAtTime(280, now + 0.55);
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.9, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    crack.connect(lp);
    lp.connect(cg);
    cg.connect(this.masterGain);
    crack.start(now, 0, 0.65);

    // 3. Pump-action rack clack (delayed)
    const pumpTime = now + 0.38;
    [0, 0.12].forEach((offset, i) => {
      if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
      const click = this.ctx.createBufferSource();
      click.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = i === 0 ? 1200 : 1850;
      bp.Q.value = 5.0;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.28, pumpTime + offset);
      g.gain.exponentialRampToValueAtTime(0.001, pumpTime + offset + 0.08);
      click.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      click.start(pumpTime + offset, Math.random(), 0.09);
    });
  }

  playEmptyClick(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'square';
    osc.frequency.setValueAtTime(1100, now);
    osc.frequency.exponentialRampToValueAtTime(320, now + 0.03);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  playGrannyHit(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [195, 282, 412].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * 1.4, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.45, now + 0.65);
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 900 + idx * 300;
      bp.Q.value = 2.4;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.24, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
      osc.connect(bp);
      bp.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.75);
    });
  }

  playJumpscare(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;

    // Dissonant screech chord
    [320, 467, 689, 1021, 1480].forEach((f) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * 0.85, now);
      osc.frequency.linearRampToValueAtTime(f * 1.25, now + 0.14);
      osc.frequency.exponentialRampToValueAtTime(f * 0.55, now + 1.15);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.22, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.25);
    });

    // Harsh distortion burst
    const n = this.ctx.createBufferSource();
    n.buffer = this.noiseBuffer;
    const ng = this.ctx.createGain();
    ng.gain.setValueAtTime(0.55, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.95);
    n.connect(ng);
    ng.connect(this.masterGain);
    n.start(now, 0, 1.0);
  }

  playPickup(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [520, 690].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + i * 0.055);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.18, now + i * 0.055);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.18);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.2);
    });
  }

  playDoorCreak(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.linearRampToValueAtTime(215, now + 0.35);
    osc.frequency.linearRampToValueAtTime(118, now + 0.65);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 540;
    bp.Q.value = 8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.22, now + 0.15);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.75);
  }

  playUnlock(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [340, 440, 560].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.2, now + i * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.28);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.3);
    });
  }

  playSpiritChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [392, 523.25, 659.25, 783.99].forEach((f, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + i * 0.09);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.16, now + i * 0.09);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 1.3);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 1.35);
    });
  }

  playPepperSpray(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, now);
    bp.frequency.linearRampToValueAtTime(1600, now + 0.55);
    bp.Q.value = 1.4;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.45, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 0.8, 0.65);
  }

  playPaperRustle(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 1800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 1.1, 0.18);
  }

  playDistantScream(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [290, 415, 620].forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f * 0.9, now);
      osc.frequency.linearRampToValueAtTime(f * 1.18, now + 0.28);
      osc.frequency.exponentialRampToValueAtTime(f * 0.52, now + 1.4);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.value = 780 + idx * 140;
      lp.Q.value = 2.6;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.14, now + 0.18);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.5);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.55);
    });
  }

  playBatSwing(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    const whoosh = this.ctx.createBufferSource();
    whoosh.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(340, now);
    bp.frequency.exponentialRampToValueAtTime(980, now + 0.14);
    bp.frequency.exponentialRampToValueAtTime(180, now + 0.34);
    const wg = this.ctx.createGain();
    wg.gain.setValueAtTime(0.01, now);
    wg.gain.linearRampToValueAtTime(0.45, now + 0.12);
    wg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    whoosh.connect(bp);
    bp.connect(wg);
    wg.connect(this.masterGain);
    whoosh.start(now, Math.random() * 0.5, 0.38);

    // Impact thud
    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(125, now + 0.18);
    thud.frequency.exponentialRampToValueAtTime(32, now + 0.42);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.001, now + 0.17);
    tg.gain.linearRampToValueAtTime(0.75, now + 0.19);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
    thud.connect(tg);
    tg.connect(this.masterGain);
    thud.start(now + 0.17);
    thud.stop(now + 0.48);
  }

  private playDrip(vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine';
    const startF = 1100 + Math.random() * 650;
    osc.frequency.setValueAtTime(startF, now);
    osc.frequency.exponentialRampToValueAtTime(startF * 1.9, now + 0.06);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  private playHeartbeat(vol: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    [0, 0.22].forEach((offset, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(idx === 0 ? 58 : 48, now + offset);
      osc.frequency.exponentialRampToValueAtTime(28, now + offset + 0.14);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(vol * (idx === 0 ? 1 : 0.72), now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.18);
    });
  }

  private playGrannyRasp(vol: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(520 + Math.random() * 140, now);
    bp.frequency.linearRampToValueAtTime(360, now + 0.65);
    bp.Q.value = 3.2;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.2);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.72);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random(), 0.75);
  }

  playHandReach(): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer || this.muted) return;
    const now = this.ctx.currentTime;
    // Soft sleeve cloth rustle + brass knob click
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1450;
    bp.Q.value = 1.8;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.14, now + 0.04);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    src.start(now, Math.random() * 1.1, 0.18);

    const knob = this.ctx.createOscillator();
    knob.type = 'triangle';
    knob.frequency.setValueAtTime(520, now + 0.09);
    knob.frequency.exponentialRampToValueAtTime(210, now + 0.15);
    const kg = this.ctx.createGain();
    kg.gain.setValueAtTime(0.16, now + 0.09);
    kg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    knob.connect(kg);
    kg.connect(this.masterGain);
    knob.start(now + 0.09);
    knob.stop(now + 0.17);
  }

  playDoorClose(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(108, now);
    thud.frequency.exponentialRampToValueAtTime(34, now + 0.16);
    const tg = this.ctx.createGain();
    tg.gain.setValueAtTime(0.45, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
    thud.connect(tg);
    tg.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.2);

    const latch = this.ctx.createOscillator();
    latch.type = 'square';
    latch.frequency.setValueAtTime(860, now + 0.05);
    latch.frequency.exponentialRampToValueAtTime(310, now + 0.09);
    const lg = this.ctx.createGain();
    lg.gain.setValueAtTime(0.14, now + 0.05);
    lg.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    latch.connect(lg);
    lg.connect(this.masterGain);
    latch.start(now + 0.05);
    latch.stop(now + 0.11);
  }

  playStairStep(sprinting: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const vol = sprinting ? 0.42 : 0.28;
    // Hollow wooden step thump
    const thud = this.ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime(98 + Math.random() * 18, now);
    thud.frequency.exponentialRampToValueAtTime(42, now + 0.12);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    thud.connect(g);
    g.connect(this.masterGain);
    thud.start(now);
    thud.stop(now + 0.14);

    // Classic loud creaking stairboard
    const creak = this.ctx.createOscillator();
    creak.type = 'sawtooth';
    const f = 220 + Math.random() * 120;
    creak.frequency.setValueAtTime(f, now + 0.02);
    creak.frequency.linearRampToValueAtTime(f * 0.72, now + 0.24);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 740;
    bp.Q.value = 7.2;
    const cg = this.ctx.createGain();
    cg.gain.setValueAtTime(0.001, now + 0.02);
    cg.gain.linearRampToValueAtTime(vol * 0.34, now + 0.07);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    creak.connect(bp);
    bp.connect(cg);
    cg.connect(this.masterGain);
    creak.start(now + 0.02);
    creak.stop(now + 0.28);
  }

  playItemDrop(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    [0, 0.09].forEach((offset, i) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(i === 0 ? 280 : 390, now + offset);
      osc.frequency.exponentialRampToValueAtTime(95, now + offset + 0.08);
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(i === 0 ? 0.38 : 0.22, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.11);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + offset);
      osc.stop(now + offset + 0.12);
    });
  }

  playAmbientHouseCreak(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sawtooth';
    const base = 68 + Math.random() * 28;
    osc.frequency.setValueAtTime(base, now);
    osc.frequency.linearRampToValueAtTime(base * 0.78, now + 1.1);
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 260;
    bp.Q.value = 5.5;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.001, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.35);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    osc.connect(bp);
    bp.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 1.25);
  }

  dispose(): void {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.ambientGain = null;
      this.started = false;
    }
  }
}
