// Web Audio API synthesizer + adaptive background music engine for Duelo de Risco
// Zero external audio files — works 100% offline in PWA mode

const STORAGE_KEY = 'sdm_pvp_muted';
const MUSIC_STORAGE_KEY = 'ddr_music_muted';

const TRACKS = {
  // Warm midnight TV studio groove (D minor / Dorian, 100 BPM)
  lobby: {
    bpm: 100,
    steps: 16,
    bass: [146.83, 0, 146.83, 0, 130.81, 0, 130.81, 0, 116.54, 0, 116.54, 0, 130.81, 0, 146.83, 0],
    arp: [293.66, 349.23, 440.0, 523.25, 440.0, 349.23, 329.63, 293.66, 233.08, 293.66, 349.23, 440.0, 392.0, 329.63, 293.66, 261.63],
    padChords: [
      [146.83, 220.0, 293.66, 349.23],
      [130.81, 196.0, 261.63, 329.63],
    ],
    bassType: 'triangle',
    arpType: 'sine',
    padType: 'triangle',
    heartbeat: false,
    filterFreq: 1350,
    volume: 0.22,
  },

  // Classic TV quiz suspense loop (C minor, 118 BPM)
  tension: {
    bpm: 118,
    steps: 16,
    bass: [65.41, 0, 0, 65.41, 65.41, 0, 77.78, 0, 73.42, 0, 0, 73.42, 61.74, 0, 65.41, 0],
    arp: [261.63, 0, 311.13, 261.63, 392.0, 0, 311.13, 0, 293.66, 0, 349.23, 293.66, 392.0, 349.23, 311.13, 0],
    padChords: [
      [130.81, 155.56, 196.0],
      [116.54, 146.83, 196.0],
    ],
    bassType: 'sawtooth',
    arpType: 'triangle',
    padType: 'sine',
    heartbeat: true,
    filterFreq: 1050,
    volume: 0.24,
  },

  // High-stakes Pergunta do Milhão climax (C harmonic minor, 134 BPM)
  decisive: {
    bpm: 134,
    steps: 16,
    bass: [65.41, 65.41, 0, 65.41, 77.78, 0, 82.41, 0, 65.41, 65.41, 0, 73.42, 98.0, 0, 92.5, 0],
    arp: [261.63, 311.13, 392.0, 493.88, 523.25, 493.88, 392.0, 311.13, 261.63, 311.13, 415.3, 493.88, 523.25, 415.3, 392.0, 311.13],
    padChords: [
      [130.81, 155.56, 196.0, 246.94],
      [130.81, 164.81, 207.65, 246.94],
    ],
    bassType: 'sawtooth',
    arpType: 'triangle',
    padType: 'sawtooth',
    heartbeat: true,
    filterFreq: 1450,
    volume: 0.26,
  },

  // Uplifting golden podium theme (C major, 112 BPM)
  victory: {
    bpm: 112,
    steps: 16,
    bass: [130.81, 0, 196.0, 0, 146.83, 0, 196.0, 0, 164.81, 0, 196.0, 0, 130.81, 0, 261.63, 0],
    arp: [523.25, 659.25, 783.99, 1046.5, 783.99, 659.25, 587.33, 783.99, 659.25, 783.99, 987.77, 1046.5, 783.99, 659.25, 523.25, 0],
    padChords: [
      [261.63, 329.63, 392.0],
      [293.66, 392.0, 493.88],
    ],
    bassType: 'triangle',
    arpType: 'triangle',
    padType: 'sine',
    heartbeat: false,
    filterFreq: 1850,
    volume: 0.22,
  },
};

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = localStorage.getItem(STORAGE_KEY) === 'true';
    this.musicMuted = localStorage.getItem(MUSIC_STORAGE_KEY) === 'true';

    this.musicBus = null;
    this.musicFilter = null;
    this.currentTrack = null;
    this.desiredTrack = 'lobby';
    this.stepIndex = 0;
    this.schedulerTimer = null;
    this.unlocked = false;

    this._bindUnlockAndVisibility();
  }

  _bindUnlockAndVisibility() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const unlock = () => {
      this.unlocked = true;
      if (!this.muted && !this.musicMuted && this.desiredTrack && !this.schedulerTimer) {
        this._startMusicLoop(this.desiredTrack);
      }
    };

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this._stopMusicLoop();
      } else if (this.unlocked && !this.muted && !this.musicMuted && this.desiredTrack) {
        this._startMusicLoop(this.desiredTrack);
      }
    });
  }

  _ensureContext() {
    if (this.muted) return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    if (!this.musicBus && this.ctx) {
      this.musicFilter = this.ctx.createBiquadFilter();
      this.musicFilter.type = 'lowpass';
      this.musicFilter.frequency.value = 1350;
      this.musicFilter.Q.value = 0.8;

      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.22;

      this.musicFilter.connect(this.musicBus);
      this.musicBus.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  isMuted() {
    return this.muted;
  }

  setMuted(value) {
    this.muted = Boolean(value);
    localStorage.setItem(STORAGE_KEY, String(this.muted));
    if (this.muted) {
      this._stopMusicLoop();
    } else if (!this.musicMuted && this.desiredTrack) {
      this._startMusicLoop(this.desiredTrack);
    }
    return this.muted;
  }

  toggleMute() {
    return this.setMuted(!this.muted);
  }

  isMusicMuted() {
    return this.musicMuted;
  }

  setMusicMuted(value) {
    this.musicMuted = Boolean(value);
    localStorage.setItem(MUSIC_STORAGE_KEY, String(this.musicMuted));
    if (this.musicMuted) {
      this._stopMusicLoop();
    } else if (!this.muted && this.desiredTrack) {
      this.unlocked = true;
      this._startMusicLoop(this.desiredTrack);
    }
    return this.musicMuted;
  }

  toggleMusic() {
    return this.setMusicMuted(!this.musicMuted);
  }

  playMusic(trackName) {
    if (!TRACKS[trackName]) return;
    this.desiredTrack = trackName;
    if (this.muted || this.musicMuted) return;
    if (this.currentTrack === trackName && this.schedulerTimer) return;
    if (!this.unlocked) return;
    this._startMusicLoop(trackName);
  }

  stopMusic() {
    this.desiredTrack = null;
    this._stopMusicLoop();
  }

  _stopMusicLoop() {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
    this.currentTrack = null;
  }

  _startMusicLoop(trackName) {
    const track = TRACKS[trackName];
    if (!track) return;
    const ctx = this._ensureContext();
    if (!ctx || !this.musicBus || !this.musicFilter) return;

    this._stopMusicLoop();
    this.currentTrack = trackName;
    this.stepIndex = 0;

    const now = ctx.currentTime;
    this.musicFilter.frequency.setTargetAtTime(track.filterFreq, now, 0.15);
    this.musicBus.gain.setTargetAtTime(track.volume, now, 0.18);

    // 16th-note step duration in ms
    const stepMs = (60 / track.bpm / 2) * 1000;
    const runStep = () => {
      if (this.muted || this.musicMuted || this.currentTrack !== trackName) {
        this._stopMusicLoop();
        return;
      }
      if (this.ctx?.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this._playMusicStep(track, this.stepIndex, stepMs / 1000);
      this.stepIndex = (this.stepIndex + 1) % track.steps;
    };

    runStep();
    this.schedulerTimer = setInterval(runStep, stepMs);
  }

  _playMusicNote({ freq, type = 'sine', duration = 0.2, gain = 0.12, attack = 0.015 }) {
    if (!this.ctx || !this.musicFilter || !freq) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(this.musicFilter);

    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  _playHeartbeatPulse(accent = false) {
    if (!this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 78 : 62, now);
    osc.frequency.exponentialRampToValueAtTime(34, now + 0.16);

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(accent ? 0.34 : 0.2, now + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.18);

    osc.connect(amp);
    amp.connect(this.musicBus);
    osc.start(now);
    osc.stop(now + 0.2);
  }

  _playSoftTick() {
    if (!this.ctx || !this.musicBus) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const amp = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(1600, now);
    osc.frequency.exponentialRampToValueAtTime(600, now + 0.03);

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(0.055, now + 0.004);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);

    osc.connect(amp);
    amp.connect(this.musicBus);
    osc.start(now);
    osc.stop(now + 0.045);
  }

  _playMusicStep(track, step, stepSec) {
    // 1. Warm sustained pad chord every 8 steps
    if (step === 0 || step === 8) {
      const chordIdx = step === 0 ? 0 : 1;
      const chord = track.padChords[chordIdx % track.padChords.length];
      chord.forEach((freq) => {
        this._playMusicNote({
          freq,
          type: track.padType,
          duration: stepSec * 7.6,
          gain: 0.06,
          attack: 0.18,
        });
      });
    }

    // 2. Pulsing bassline
    const bassFreq = track.bass[step];
    if (bassFreq) {
      this._playMusicNote({
        freq: bassFreq,
        type: track.bassType,
        duration: stepSec * 1.4,
        gain: 0.16,
        attack: 0.012,
      });
    }

    // 3. Subtle melodic arpeggio
    const arpFreq = track.arp[step];
    if (arpFreq) {
      this._playMusicNote({
        freq: arpFreq,
        type: track.arpType,
        duration: stepSec * 0.9,
        gain: 0.085,
        attack: 0.01,
      });
    }

    // 4. Suspense heartbeat & studio clockwork tick
    if (track.heartbeat) {
      if (step % 4 === 0) this._playHeartbeatPulse(true);
      else if (step % 4 === 1) this._playHeartbeatPulse(false);
      if (step % 2 === 0) this._playSoftTick();
    } else if (step % 4 === 2) {
      this._playSoftTick();
    }
  }

  // ==================== SOUND EFFECTS (SFX) ====================

  _playTone({
    freq = 440,
    endFreq = null,
    type = 'sine',
    duration = 0.15,
    gain = 0.14,
    delay = 0,
    attack = 0.01,
  }) {
    const ctx = this._ensureContext();
    if (!ctx) return;

    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }

    amp.gain.setValueAtTime(0.0001, now);
    amp.gain.linearRampToValueAtTime(gain, now + attack);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(amp);
    amp.connect(ctx.destination);

    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  click() {
    this._playTone({ freq: 620, endFreq: 780, type: 'triangle', duration: 0.055, gain: 0.08 });
  }

  tick(urgent = false) {
    if (urgent) {
      this._playTone({ freq: 980, endFreq: 880, type: 'square', duration: 0.07, gain: 0.09 });
    } else {
      this._playTone({ freq: 720, type: 'sine', duration: 0.05, gain: 0.06 });
    }
  }

  answerLock() {
    this._playTone({ freq: 440, type: 'triangle', duration: 0.09, gain: 0.12, delay: 0 });
    this._playTone({ freq: 660, type: 'triangle', duration: 0.14, gain: 0.12, delay: 0.06 });
  }

  correct() {
    // Bright TV quiz fanfare arpeggio (C5 - E5 - G5 - C6)
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      this._playTone({
        freq,
        type: 'triangle',
        duration: i === notes.length - 1 ? 0.42 : 0.16,
        gain: 0.14,
        delay: i * 0.075,
      });
    });
  }

  wrong() {
    // Classic low studio buzzer
    this._playTone({ freq: 185, endFreq: 130, type: 'sawtooth', duration: 0.36, gain: 0.13, delay: 0 });
    this._playTone({ freq: 174, endFreq: 118, type: 'square', duration: 0.36, gain: 0.08, delay: 0.04 });
  }

  ability(abilityId) {
    switch (abilityId) {
      case 'nevoa':
        this._playTone({ freq: 520, endFreq: 140, type: 'sawtooth', duration: 0.38, gain: 0.11 });
        this._playTone({ freq: 310, endFreq: 95, type: 'sine', duration: 0.42, gain: 0.12, delay: 0.04 });
        break;
      case 'pressao':
        this._playTone({ freq: 740, endFreq: 520, type: 'square', duration: 0.12, gain: 0.1, delay: 0 });
        this._playTone({ freq: 740, endFreq: 460, type: 'square', duration: 0.18, gain: 0.11, delay: 0.14 });
        break;
      case 'escudo':
        this._playTone({ freq: 440, endFreq: 880, type: 'sine', duration: 0.32, gain: 0.12, delay: 0 });
        this._playTone({ freq: 659.25, endFreq: 1318.5, type: 'triangle', duration: 0.34, gain: 0.09, delay: 0.05 });
        break;
      case 'cartas':
        this._playTone({ freq: 900, endFreq: 420, type: 'triangle', duration: 0.08, gain: 0.11, delay: 0 });
        this._playTone({ freq: 1100, endFreq: 560, type: 'triangle', duration: 0.1, gain: 0.11, delay: 0.09 });
        break;
      case 'universitarios':
        this._playTone({ freq: 587.33, type: 'sine', duration: 0.14, gain: 0.1, delay: 0 });
        this._playTone({ freq: 739.99, type: 'sine', duration: 0.14, gain: 0.1, delay: 0.08 });
        this._playTone({ freq: 880, type: 'sine', duration: 0.22, gain: 0.12, delay: 0.16 });
        break;
      default:
        this._playTone({ freq: 600, endFreq: 900, type: 'triangle', duration: 0.18, gain: 0.1 });
    }
  }

  decisiveChord() {
    const chord = [130.81, 196.0, 261.63, 311.13, 392.0, 523.25];
    chord.forEach((freq, i) => {
      this._playTone({
        freq,
        type: i < 2 ? 'sawtooth' : 'triangle',
        duration: 1.15,
        gain: i < 2 ? 0.075 : 0.065,
        delay: i * 0.03,
        attack: 0.06,
      });
    });
  }

  victory() {
    const melody = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
    const delays = [0, 0.1, 0.2, 0.32, 0.5, 0.62];
    melody.forEach((freq, i) => {
      this._playTone({
        freq,
        type: 'triangle',
        duration: i === melody.length - 1 ? 0.6 : 0.16,
        gain: 0.14,
        delay: delays[i],
      });
    });
  }
}

export const sound = new SoundEngine();
