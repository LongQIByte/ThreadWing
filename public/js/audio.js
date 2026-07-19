export class Feedback {
  constructor() {
    this.context = null;
    this.soundEnabled = localStorage.getItem('threadWingSound') !== 'off';
    this.hapticEnabled = localStorage.getItem('threadWingHaptic') !== 'off';
  }

  unlock() {
    if (!this.soundEnabled) return;
    const activation = navigator.userActivation;
    if (!this.context && activation && !activation.isActive && !activation.hasBeenActive) return;
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (AudioContext) this.context = new AudioContext();
    }
    if (this.context?.state === 'suspended') this.context.resume();
  }

  setSound(enabled) {
    this.soundEnabled = Boolean(enabled);
    localStorage.setItem('threadWingSound', enabled ? 'on' : 'off');
    if (enabled) {
      this.unlock();
      this.success();
    }
  }

  setHaptic(enabled) {
    this.hapticEnabled = Boolean(enabled);
    localStorage.setItem('threadWingHaptic', enabled ? 'on' : 'off');
    if (enabled) this.vibrate(12);
  }

  keyDown(accent = false) {
    this.unlock();
    this.#noise(.025, accent ? .075 : .05, accent ? 1150 : 820);
    this.#tone(accent ? 190 : 145, .035, 'triangle', accent ? .055 : .035);
    this.vibrate(accent ? 14 : 8);
  }

  keyUp() {
    this.#noise(.014, .022, 1050);
    this.#tone(240, .018, 'sine', .018);
  }

  tick() {
    this.#noise(.01, .026, 1900);
    this.#tone(720, .018, 'square', .018);
    this.vibrate(5);
  }

  voiceStart() {
    this.unlock();
    this.#tone(330, .07, 'sine', .04);
    this.#tone(495, .08, 'sine', .035, .055);
    this.vibrate([18, 28, 12]);
  }

  voiceEnd() {
    this.#tone(480, .055, 'sine', .035);
    this.#tone(300, .075, 'sine', .035, .045);
    this.vibrate(16);
  }

  success() {
    this.unlock();
    this.#tone(440, .07, 'sine', .028);
    this.#tone(660, .09, 'sine', .025, .055);
    this.vibrate(10);
  }

  error() {
    this.unlock();
    this.#tone(180, .1, 'sawtooth', .028);
    this.#tone(130, .12, 'sawtooth', .022, .075);
    this.vibrate([25, 35, 25]);
  }

  vibrate(pattern = 8) {
    const activated = !navigator.userActivation || navigator.userActivation.hasBeenActive;
    if (this.hapticEnabled && activated && navigator.vibrate) navigator.vibrate(pattern);
  }

  #tone(frequency, duration, type, volume, delay = 0) {
    if (!this.soundEnabled || !this.context) return;
    const now = this.context.currentTime + delay;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(60, frequency * .72), now + duration);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + .004);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    oscillator.connect(gain).connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + .01);
  }

  #noise(duration, volume, frequency) {
    if (!this.soundEnabled || !this.context) return;
    const frameCount = Math.ceil(this.context.sampleRate * duration);
    const buffer = this.context.createBuffer(1, frameCount, this.context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let index = 0; index < frameCount; index += 1) {
      channel[index] = (Math.random() * 2 - 1) * (1 - index / frameCount);
    }
    const source = this.context.createBufferSource();
    const filter = this.context.createBiquadFilter();
    const gain = this.context.createGain();
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = .8;
    gain.gain.value = volume;
    source.buffer = buffer;
    source.connect(filter).connect(gain).connect(this.context.destination);
    source.start();
  }
}
