/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * SGX Audio Engine & Cosmic Web Audio Synthesizer
 * Supports procedural "PartOne" (Observatory Ambient) and "PartTwo" (Deep Space Cosmic Adventure),
 * plus custom user MP3/WAV tracks, Dragon SFX, and real-time FFT analysis.
 */

import {
  CLOUDFLARE_AUDIO_TRACKS,
  isBackgroundMusicTrack
} from '../config/cloudflare-assets';

export type MusicTrackId = 'PartOne' | 'PartTwo' | 'PartThree' | 'Boss' | 'None';
export type ActiveMusicTrackId = Exclude<MusicTrackId, 'None'>;

export const DEFAULT_PART_ONE_TRACK_URL = CLOUDFLARE_AUDIO_TRACKS.PartOne.url;
export const DEFAULT_PART_TWO_TRACK_URL = CLOUDFLARE_AUDIO_TRACKS.PartTwo.url;
export const DEFAULT_PART_THREE_TRACK_URL = CLOUDFLARE_AUDIO_TRACKS.PartThree.url;
export const DEFAULT_BOSS_TRACK_URL = CLOUDFLARE_AUDIO_TRACKS.Boss.url;

const SGX_MUSIC_MUTED_STORAGE_KEY = 'sgx_music_muted';

class SGXAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private analyser: AnalyserNode | null = null;

  private isMuted: boolean = false;
  private isMusicMuted: boolean = this.readPersistedMusicMuted();
  private volume: number = 0.7;
  private readonly baseMusicGain: number = 0.7;
  private musicMutedListeners: Set<(muted: boolean) => void> = new Set();

  // Active music tracking
  private currentTrack: MusicTrackId = 'None';
  private lastRequestedTrack: ActiveMusicTrackId = 'PartOne';
  private musicLoopTimer: number | null = null;
  private partOneChordStep: number = 0;
  private partTwoStep: number = 0;
  private activePadNodes: OscillatorNode[] = [];

  // Single active HTMLAudioElement for clean zero-overlap zone switching
  private activeMusicAudio: HTMLAudioElement | null = null;
  private playRequestToken: number = 0;
  private pendingGestureRetryAttached: boolean = false;

  private readPersistedMusicMuted(): boolean {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        return window.localStorage.getItem(SGX_MUSIC_MUTED_STORAGE_KEY) === 'true';
      }
    } catch {
      // Safe fallback when storage is unavailable
    }
    return false;
  }

  private isMusicAudioElement(audio: HTMLAudioElement | null, trackUrlHint?: string): boolean {
    return isBackgroundMusicTrack(trackUrlHint || audio?.currentSrc || audio?.src || '');
  }

  private createLoopingAudioElement(url: string): HTMLAudioElement {
    const audio = new Audio(url);
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = this.volume;
    const isMusic = isBackgroundMusicTrack(url);
    audio.muted = this.isMuted || (isMusic && this.isMusicMuted);
    return audio;
  }

  private releaseActiveAudioElement() {
    if (!this.activeMusicAudio) return;
    const oldAudio = this.activeMusicAudio;
    this.activeMusicAudio = null;
    try {
      oldAudio.pause();
      oldAudio.currentTime = 0;
    } catch {
      // Safe no-op
    }
    try {
      oldAudio.removeAttribute('src');
      oldAudio.src = '';
      oldAudio.load();
    } catch {
      // Safe no-op
    }
  }

  private schedulePlayOnNextGesture() {
    if (typeof window === 'undefined' || this.pendingGestureRetryAttached) return;
    this.pendingGestureRetryAttached = true;

    const retry = () => {
      this.pendingGestureRetryAttached = false;
      window.removeEventListener('pointerdown', retry);
      window.removeEventListener('keydown', retry);
      this.initContext();
    };

    window.addEventListener('pointerdown', retry, { once: true, passive: true });
    window.addEventListener('keydown', retry, { once: true, passive: true });
  }

  private playAudioElementSafely(audio: HTMLAudioElement, token: number, restart = false) {
    if (this.playRequestToken !== token || this.activeMusicAudio !== audio) return;
    audio.loop = true;
    audio.volume = this.volume;
    const isMusic = this.isMusicAudioElement(audio);
    audio.muted = this.isMuted || (isMusic && this.isMusicMuted);
    if (restart) {
      try {
        audio.currentTime = 0;
      } catch {}
    }
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        if (this.playRequestToken === token && this.activeMusicAudio === audio) {
          this.schedulePlayOnNextGesture();
        }
      });
    }
  }

  public initContext() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.setValueAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime);

        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.setValueAtTime(this.isMusicMuted ? 0 : this.baseMusicGain, this.ctx.currentTime);

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.setValueAtTime(0.85, this.ctx.currentTime);

        this.analyser = this.ctx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.8;

        this.musicGain.connect(this.masterGain);
        this.sfxGain.connect(this.masterGain);
        this.masterGain.connect(this.analyser);
        this.analyser.connect(this.ctx.destination);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }

    // Resume active looping soundtrack if browser autoplay previously blocked start()
    const isMusicPausedSilenced =
      this.isMuted ||
      (this.isMusicAudioElement(this.activeMusicAudio) && this.isMusicMuted);
    if (this.currentTrack !== 'None' && this.activeMusicAudio?.paused && !isMusicPausedSilenced) {
      this.playAudioElementSafely(this.activeMusicAudio, this.playRequestToken, false);
    }
  }

  public setMute(muted: boolean) {
    this.isMuted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setValueAtTime(muted ? 0 : this.volume, this.ctx.currentTime);
    }
    if (this.activeMusicAudio) {
      const musicBlocked = this.isMusicAudioElement(this.activeMusicAudio) && this.isMusicMuted;
      const effectivelyMuted = muted || musicBlocked;
      this.activeMusicAudio.muted = effectivelyMuted;
      if (!effectivelyMuted && this.currentTrack !== 'None' && this.activeMusicAudio.paused) {
        this.playAudioElementSafely(this.activeMusicAudio, this.playRequestToken, false);
      }
    }
  }

  /**
   * Mutes/unmutes ONLY the 4 background music tracks (PartOne.mp3, PartTwo.mp3, PartThree.MP3, Boss.MP3)
   * without silencing any game or UI sound effects (SFX).
   */
  public setMusicMuted(muted: boolean) {
    this.isMusicMuted = muted;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(SGX_MUSIC_MUTED_STORAGE_KEY, muted ? 'true' : 'false');
      }
    } catch {
      // Safe no-op
    }

    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setValueAtTime(muted ? 0 : this.baseMusicGain, this.ctx.currentTime);
    }

    if (this.activeMusicAudio && this.isMusicAudioElement(this.activeMusicAudio)) {
      const effectivelyMuted = this.isMuted || muted;
      this.activeMusicAudio.muted = effectivelyMuted;
      if (!effectivelyMuted && this.currentTrack !== 'None' && this.activeMusicAudio.paused) {
        this.playAudioElementSafely(this.activeMusicAudio, this.playRequestToken, false);
      }
    }

    this.musicMutedListeners.forEach((listener) => listener(muted));
  }

  public toggleMusicMuted(): boolean {
    const next = !this.isMusicMuted;
    this.setMusicMuted(next);
    return next;
  }

  public getIsMusicMuted(): boolean {
    return this.isMusicMuted;
  }

  public subscribeMusicMuted(listener: (muted: boolean) => void): () => void {
    this.musicMutedListeners.add(listener);
    return () => {
      this.musicMutedListeners.delete(listener);
    };
  }

  public setVolume(vol: number) {
    this.volume = Math.max(0, Math.min(1, vol));
    if (this.masterGain && this.ctx && !this.isMuted) {
      this.masterGain.gain.setValueAtTime(this.volume, this.ctx.currentTime);
    }
    if (this.activeMusicAudio) {
      this.activeMusicAudio.volume = this.volume;
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public getIsMuted(): boolean {
    return this.isMuted;
  }

  public getCurrentTrack(): MusicTrackId {
    return this.currentTrack;
  }

  public getLastRequestedTrack(): ActiveMusicTrackId {
    return this.lastRequestedTrack;
  }

  public playMusicTrack(trackId: ActiveMusicTrackId, forceRestart = false) {
    this.lastRequestedTrack = trackId;
    const trackUrl = CLOUDFLARE_AUDIO_TRACKS[trackId].url;
    if (this.currentTrack === trackId && !forceRestart && this.activeMusicAudio) {
      const effectivelyMuted =
        this.isMuted || (this.isMusicAudioElement(this.activeMusicAudio, trackUrl) && this.isMusicMuted);
      this.activeMusicAudio.muted = effectivelyMuted;
      if (this.activeMusicAudio.paused && !effectivelyMuted) {
        this.playAudioElementSafely(this.activeMusicAudio, this.playRequestToken, false);
      }
      return;
    }

    this.stopMusic();
    this.initContext();
    const token = ++this.playRequestToken;
    this.currentTrack = trackId;

    if (typeof Audio !== 'undefined') {
      const audio = this.createLoopingAudioElement(trackUrl);
      this.activeMusicAudio = audio;
      this.playAudioElementSafely(audio, token, true);
      return;
    }

    // Procedural Ambient fallback only in non-DOM environments
    if (trackId === 'PartOne') {
      this.partOneChordStep = 0;
      this.playPartOneStep();
      this.musicLoopTimer = window.setInterval(() => {
        this.playPartOneStep();
      }, 2800);
    } else {
      this.partTwoStep = 0;
      this.musicLoopTimer = window.setInterval(() => {
        this.playPartTwoStep();
      }, 125);
    }
  }

  /**
   * PART ONE: Observatory Ambient (PartOne.mp3 loop)
   */
  public playPartOneMusic(forceRestart = false) {
    this.playMusicTrack('PartOne', forceRestart);
  }

  private playPartOneStep() {
    if (!this.ctx || !this.musicGain || this.isMuted || this.isMusicMuted) return;
    const now = this.ctx.currentTime;

    // Chords (Hz): D minor 9 -> Bb Maj 7 -> G min 9 -> A sus 4
    const chords = [
      [146.83, 220.00, 261.63, 329.63, 440.00], // D3, A3, C4, E4, A4
      [116.54, 174.61, 233.08, 293.66, 349.23], // Bb2, F3, Bb3, D4, F4
      [98.00, 146.83, 196.00, 293.66, 392.00],  // G2, D3, G3, D4, G4
      [110.00, 164.81, 220.00, 293.66, 440.00]  // A2, E3, A3, D4, A4
    ];

    const currentChord = chords[this.partOneChordStep % chords.length];
    this.partOneChordStep++;

    // Soft warm pad chord with slow attack and release
    currentChord.forEach((freq, i) => {
      if (!this.ctx || !this.musicGain) return;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      const filter = this.ctx.createBiquadFilter();

      osc.type = i === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1400, now);

      const amp = (0.04 / (i + 1)) * this.volume;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(amp, now + 0.8);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.75);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicGain);

      osc.start(now);
      osc.stop(now + 2.8);
    });

    // Shimmering celestial chimes / celesta bell notes
    const bellNotes = [587.33, 659.25, 880.00, 1046.50, 1174.66, 1318.51];
    for (let b = 0; b < 3; b++) {
      const bellFreq = bellNotes[(this.partOneChordStep * 2 + b * 2) % bellNotes.length];
      const delay = 0.4 + b * 0.7;
      const bellOsc = this.ctx.createOscillator();
      const bellGain = this.ctx.createGain();

      bellOsc.type = 'sine';
      bellOsc.frequency.setValueAtTime(bellFreq, now + delay);

      bellGain.gain.setValueAtTime(0.03 * this.volume, now + delay);
      bellGain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 1.2);

      bellOsc.connect(bellGain);
      bellGain.connect(this.musicGain);

      bellOsc.start(now + delay);
      bellOsc.stop(now + delay + 1.2);
    }
  }

  /**
   * PART TWO: Deep Space / Vortex Selection (PartTwo.mp3 loop)
   */
  public playPartTwoMusic(forceRestart = false) {
    this.playMusicTrack('PartTwo', forceRestart);
  }

  /**
   * PART THREE: Showcase, Spark, Bio & Ring Minigame / Flight (PartThree.MP3 loop)
   */
  public playPartThreeMusic(forceRestart = false) {
    this.playMusicTrack('PartThree', forceRestart);
  }

  /**
   * BOSS: Final Red Vortex Boss Fight (Boss.MP3 loop)
   */
  public playBossMusic(forceRestart = false) {
    this.playMusicTrack('Boss', forceRestart);
  }

  private playPartTwoStep() {
    if (!this.ctx || !this.musicGain || this.isMuted || this.isMusicMuted) return;
    const now = this.ctx.currentTime;
    const step = this.partTwoStep % 32;
    this.partTwoStep++;

    // Bassline (Sawtooth with lowpass cutoff)
    // C minor / Eb major heroic cosmic progression
    const bassScale = [
      130.81, 130.81, 196.00, 130.81, // C3, C3, G3, C3
      155.56, 155.56, 233.08, 155.56, // Eb3, Eb3, Bb3, Eb3
      174.61, 174.61, 261.63, 174.61, // F3, F3, C4, F3
      196.00, 196.00, 293.66, 261.63  // G3, G3, D4, C4
    ];
    const bassNote = bassScale[(Math.floor(step / 2)) % bassScale.length];

    if (step % 2 === 0) {
      const bOsc = this.ctx.createOscillator();
      const bFilter = this.ctx.createBiquadFilter();
      const bGain = this.ctx.createGain();

      bOsc.type = 'sawtooth';
      bOsc.frequency.setValueAtTime(bassNote / 2, now); // 1 octave lower

      bFilter.type = 'lowpass';
      bFilter.frequency.setValueAtTime(450, now);
      bFilter.Q.setValueAtTime(3, now);

      bGain.gain.setValueAtTime(0.08 * this.volume, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      bOsc.connect(bFilter);
      bFilter.connect(bGain);
      bGain.connect(this.musicGain);

      bOsc.start(now);
      bOsc.stop(now + 0.18);
    }

    // Heroic Cosmic Arpeggiator (Deep Space / Star Fox sparkle)
    const arpScale = [523.25, 659.25, 783.99, 987.77, 1046.50, 1318.51, 1567.98, 1975.53]; // C, E, G, B, C, E, G, B
    const arpNote = arpScale[step % arpScale.length];

    const arpOsc = this.ctx.createOscillator();
    const arpGain = this.ctx.createGain();
    arpOsc.type = 'triangle';
    arpOsc.frequency.setValueAtTime(arpNote, now);

    arpGain.gain.setValueAtTime(0.04 * this.volume, now);
    arpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);

    arpOsc.connect(arpGain);
    arpGain.connect(this.musicGain);
    arpOsc.start(now);
    arpOsc.stop(now + 0.09);

    // Cosmic Snare / Shaker on beat 4, 12, 20, 28
    if (step % 8 === 4) {
      const bufferSize = this.ctx.sampleRate * 0.08;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.3));
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      const nFilter = this.ctx.createBiquadFilter();
      nFilter.type = 'highpass';
      nFilter.frequency.setValueAtTime(2200, now);

      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.06 * this.volume, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);

      noise.connect(nFilter);
      nFilter.connect(nGain);
      nGain.connect(this.musicGain);
      noise.start(now);
      noise.stop(now + 0.08);
    }

    // Cosmic Kick Drum on 0, 8, 16, 24
    if (step % 8 === 0) {
      const kOsc = this.ctx.createOscillator();
      const kGain = this.ctx.createGain();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(140, now);
      kOsc.frequency.exponentialRampToValueAtTime(38, now + 0.1);

      kGain.gain.setValueAtTime(0.2 * this.volume, now);
      kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      kOsc.connect(kGain);
      kGain.connect(this.musicGain);
      kOsc.start(now);
      kOsc.stop(now + 0.12);
    }
  }

  /**
   * Stop active music cleanly without overlapping audio elements
   */
  public stopMusic() {
    this.playRequestToken++;
    this.currentTrack = 'None';
    if (this.musicLoopTimer) {
      clearInterval(this.musicLoopTimer);
      this.musicLoopTimer = null;
    }
    this.releaseActiveAudioElement();
    this.activePadNodes.forEach((node) => {
      try { node.stop(); } catch {}
    });
    this.activePadNodes = [];
  }

  // ==========================================
  // DRAGON & CELESTIAL SOUND EFFECTS
  // ==========================================

  /**
   * Resonant Dragon Roar / Cosmic Growl
   */
  public playDragonRoar() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;

    try {
      const now = this.ctx.currentTime;
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(120, now);
      osc1.frequency.linearRampToValueAtTime(70, now + 0.3);
      osc1.frequency.linearRampToValueAtTime(150, now + 0.6);
      osc1.frequency.exponentialRampToValueAtTime(40, now + 1.1);

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(180, now);
      osc2.frequency.linearRampToValueAtTime(110, now + 0.3);
      osc2.frequency.exponentialRampToValueAtTime(50, now + 1.1);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(800, now);
      filter.frequency.exponentialRampToValueAtTime(300, now + 1.1);
      filter.Q.setValueAtTime(4, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.22 * this.volume, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);

      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 1.1);
      osc2.stop(now + 1.1);
    } catch {}
  }

  /**
   * Celestial Ring Pickup Chime (Golden chime with harmonic sparkle)
   */
  public playRingCollectSound(ringNumber = 1) {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;

    try {
      const now = this.ctx.currentTime;
      // Ascending pitch based on ring number (1-7)
      const baseFreq = 523.25 * Math.pow(1.05946, (ringNumber - 1) * 2);

      const notes = [baseFreq, baseFreq * 1.25, baseFreq * 1.5, baseFreq * 2];
      notes.forEach((freq, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.04);

        gain.gain.setValueAtTime(0.14 * this.volume, now + idx * 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.04 + 0.4);

        osc.connect(gain);
        gain.connect(this.sfxGain);

        osc.start(now + idx * 0.04);
        osc.stop(now + idx * 0.04 + 0.45);
      });
    } catch {}
  }

  /**
   * Dragon Boost / Thruster Whoosh
   */
  public playDragonBoost() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;

    try {
      const now = this.ctx.currentTime;
      const bufferSize = this.ctx.sampleRate * 0.35;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1);
      }

      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(300, now);
      filter.frequency.exponentialRampToValueAtTime(1400, now + 0.15);
      filter.frequency.exponentialRampToValueAtTime(200, now + 0.35);

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.18 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);

      noise.start(now);
      noise.stop(now + 0.35);
    } catch {}
  }

  /**
   * Hyperspace Warp Jump (Deep Space / Star Fox Warp)
   */
  public playWarpJump() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;

    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(2400, now + 0.8);

      gain.gain.setValueAtTime(0.01, now);
      gain.gain.linearRampToValueAtTime(0.25 * this.volume, now + 0.5);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);

      osc.connect(gain);
      gain.connect(this.sfxGain);

      osc.start(now);
      osc.stop(now + 0.9);
    } catch {}
  }

  /**
   * Astral Doorway Open Shimmer
   */
  public playDoorOpenSound() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;

    try {
      const now = this.ctx.currentTime;
      const freqs = [330, 440, 660, 880, 1320];
      freqs.forEach((freq, idx) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();

        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.05);

        gain.gain.setValueAtTime(0.08 * this.volume, now + idx * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.6);

        osc.connect(gain);
        gain.connect(this.sfxGain);

        osc.start(now + idx * 0.05);
        osc.stop(now + idx * 0.05 + 0.65);
      });
    } catch {}
  }

  /**
   * UI Click
   */
  public playClickSound() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;

    try {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(1200, this.ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(300, this.ctx.currentTime + 0.04);

      gain.gain.setValueAtTime(0.08 * this.volume, this.ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + 0.04);

      osc.connect(gain);
      gain.connect(this.sfxGain);

      osc.start();
      osc.stop(this.ctx.currentTime + 0.04);
    } catch {}
  }

  /**
   * Live FFT Telemetry
   */
  public getAudioTelemetry(): { bass: number; mids: number; highs: number; peak: number } {
    if (!this.analyser) {
      return { bass: 0.05, mids: 0.05, highs: 0.05, peak: 0.05 };
    }

    const bufferLength = this.analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    this.analyser.getByteFrequencyData(dataArray);

    let bassSum = 0;
    let midsSum = 0;
    let highsSum = 0;
    let peak = 0;

    const bassBins = Math.min(10, bufferLength);
    for (let i = 1; i < bassBins; i++) {
      bassSum += dataArray[i];
      if (dataArray[i] > peak) peak = dataArray[i];
    }

    const midBins = Math.min(45, bufferLength);
    for (let i = bassBins; i < midBins; i++) {
      midsSum += dataArray[i];
      if (dataArray[i] > peak) peak = dataArray[i];
    }

    for (let i = midBins; i < bufferLength; i++) {
      highsSum += dataArray[i];
      if (dataArray[i] > peak) peak = dataArray[i];
    }

    const bass = bassSum / (bassBins * 255);
    const mids = midsSum / ((midBins - bassBins) * 255);
    const highs = highsSum / ((bufferLength - midBins) * 255);

    return {
      bass: Math.min(1, bass * 1.5),
      mids: Math.min(1, mids * 1.6),
      highs: Math.min(1, highs * 2.0),
      peak: peak / 255
    };
  }

  public playCollectSound() {
    this.playRingCollectSound(1);
  }

  public playPillarSwitchSound() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.exponentialRampToValueAtTime(880, now + 0.15);
      gain.gain.setValueAtTime(0.12 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.2);
    } catch {}
  }

  public playPulseSound() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(80, now);
      osc.frequency.exponentialRampToValueAtTime(40, now + 0.35);
      gain.gain.setValueAtTime(0.25 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.35);
    } catch {}
  }

  public playArcadeRingSound() {
    this.playRingCollectSound(2);
  }

  public playArcadeJumpSound() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(150, now);
      osc.frequency.exponentialRampToValueAtTime(600, now + 0.12);
      gain.gain.setValueAtTime(0.12 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.12);
    } catch {}
  }

  public playArcadeCrashSound() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(30, now + 0.25);
      gain.gain.setValueAtTime(0.25 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.25);
    } catch {}
  }

  public playSpatialBeaconPulse(beaconX: number, beaconZ: number, camX: number, camZ: number, pitch = 440) {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;
    try {
      const dx = beaconX - camX;
      const dz = beaconZ - camZ;
      const dist = Math.sqrt(dx * dx + dz * dz);
      const maxDist = 35;
      if (dist > maxDist) return;
      const attenuation = Math.max(0, 1 - dist / maxDist);
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(pitch, now);
      osc.frequency.exponentialRampToValueAtTime(pitch * 0.7, now + 0.15);
      gain.gain.setValueAtTime(attenuation * 0.15 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch {}
  }

  public playDragonLaserSound() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.14);
      gain.gain.setValueAtTime(0.14 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.15);
    } catch {}
  }

  public playBossChargeSound() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(420, now + 0.65);
      gain.gain.setValueAtTime(0.16 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.68);
    } catch {}
  }

  public playBossLaserSound() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(360, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.28);
      gain.gain.setValueAtTime(0.2 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.3);
    } catch {}
  }

  public playDamageHitSound() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(140, now);
      osc.frequency.exponentialRampToValueAtTime(45, now + 0.22);
      gain.gain.setValueAtTime(0.22 * this.volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.24);
    } catch {}
  }

  public playBossVictoryFanfare() {
    if (this.isMuted) return;
    this.initContext();
    if (!this.ctx || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((freq, i) => {
        if (!this.ctx || !this.sfxGain) return;
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        const start = now + i * 0.11;
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.18 * this.volume, start);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.55);
        osc.connect(gain);
        gain.connect(this.sfxGain);
        osc.start(start);
        osc.stop(start + 0.55);
      });
    } catch {}
  }

  public toggleCyberSynth(start?: boolean): boolean {
    if (start === false) {
      this.stopMusic();
      return false;
    }
    if (this.currentTrack === 'PartTwo') {
      this.stopMusic();
      return false;
    } else {
      this.playPartTwoMusic(true);
      return true;
    }
  }
}

export const soundEngine = new SGXAudioEngine();
