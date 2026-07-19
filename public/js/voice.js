export class VoiceInput extends EventTarget {
  constructor({ i18n, language = 'en-US' } = {}) {
    super();
    this.Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.i18n = i18n;
    this.language = language;
    this.recognition = null;
    this.listening = false;
    this.finalText = '';
    this.interimText = '';
    this.sent = false;
  }

  get supported() {
    return Boolean(this.Recognition);
  }

  setLanguage(language) {
    this.language = language;
    if (this.recognition) this.recognition.lang = language;
  }

  start() {
    if (!this.supported || this.listening) return false;
    this.finalText = '';
    this.interimText = '';
    this.sent = false;
    this.listening = true;

    const recognition = new this.Recognition();
    this.recognition = recognition;
    recognition.lang = this.language;
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.addEventListener('start', () => this.#emit('start', {}));
    recognition.addEventListener('result', (event) => this.#handleResult(event));
    recognition.addEventListener('error', (event) => {
      const keys = {
        'not-allowed': 'voice.permission',
        'no-speech': 'voice.noSpeech',
        network: 'voice.network',
      };
      const message = keys[event.error]
        ? this.i18n.t(keys[event.error])
        : this.i18n.t('voice.failed', { error: event.error });
      this.#emit('error', { message });
    });
    recognition.addEventListener('end', () => this.#finish());

    try {
      recognition.start();
      return true;
    } catch (error) {
      this.listening = false;
      this.#emit('error', { message: error.message });
      return false;
    }
  }

  stop() {
    if (!this.listening) return;
    try {
      this.recognition?.stop();
    } catch {
      this.#finish();
    }
  }

  cancel() {
    this.sent = true;
    this.listening = false;
    this.recognition?.abort();
  }

  #handleResult(event) {
    let interim = '';
    for (let index = event.resultIndex; index < event.results.length; index += 1) {
      const transcript = event.results[index][0]?.transcript || '';
      if (event.results[index].isFinal) this.finalText += transcript;
      else interim += transcript;
    }
    this.interimText = interim;
    this.#emit('transcript', { text: `${this.finalText}${interim}`.trim() });
  }

  #finish() {
    if (!this.listening && this.sent) return;
    this.listening = false;
    const text = `${this.finalText}${this.interimText}`.trim();
    this.#emit('end', { text });
    if (text && !this.sent) {
      this.sent = true;
      this.#emit('final', { text });
    }
  }

  #emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}
