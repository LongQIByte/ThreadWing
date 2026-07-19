const $ = (selector) => document.querySelector(selector);

const ITEM_ACTIVITY_KEYS = {
  reasoning: 'activity.reasoning',
  commandExecution: 'activity.commandExecution',
  fileChange: 'activity.fileChange',
  mcpToolCall: 'activity.mcpToolCall',
  webSearch: 'activity.webSearch',
  agentMessage: 'activity.agentMessage',
  plan: 'activity.plan',
};

export class Interface extends EventTarget {
  constructor({ i18n }) {
    super();
    this.i18n = i18n;
    this.threads = [];
    this.selectedThreadId = null;
    this.interaction = null;
    this.responseText = '';
    this.toastTimer = null;
    this.taskNoticeTimer = null;
    this.taskNoticeThread = null;
    this.displayBeforeVoice = '';
    this.displayState = { key: 'display.initial', values: {}, empty: true };
    this.connectionState = { state: 'connecting', url: '' };
    this.activityState = { key: 'status.ready', running: false };
    this.voiceState = { listening: false, transcript: '' };
    this.networkState = { addresses: [], currentOrigin: '' };

    document.addEventListener('click', (event) => {
      const target = event.target.closest('[data-action]');
      if (!target) return;
      this.#emit('action', {
        action: target.dataset.action,
        element: target,
        threadId: target.dataset.threadId,
      });
    });

    $('#threadSearch').addEventListener('input', () => this.#renderThreads());
    $('#composerForm').addEventListener('submit', (event) => {
      event.preventDefault();
      const text = $('#composerInput').value.trim();
      if (text) this.#emit('action', { action: 'composer-submit', text });
    });
    $('#composerInput').addEventListener('keydown', (event) => {
      if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        $('#composerForm').requestSubmit();
      }
    });
    $('#interactionForm').addEventListener('submit', (event) => {
      event.preventDefault();
      this.#submitQuestions();
    });
    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') this.closeSheets();
    });
    this.i18n.addEventListener('change', () => this.#refreshLanguage());

    this.i18n.apply();
    this.#writeDisplay(this.i18n.t('display.initial'), true);
    this.#updateClock();
    setInterval(() => this.#updateClock(), 15_000);
  }

  setConnection({ state, url }) {
    this.connectionState = { state, url };
    const element = $('#linkStatus');
    element.classList.remove('connected', 'failed');
    if (state === 'connected') element.classList.add('connected');
    if (state === 'failed') element.classList.add('failed');
    $('#linkLabel').textContent = this.i18n.t(`connection.${state}`);
    const noteKey = state === 'connected'
      ? 'connection.noteConnected'
      : state === 'connecting' ? 'connection.noteConnecting' : 'connection.noteFailed';
    $('#connectionNote').textContent = this.i18n.t(noteKey, { url });
  }

  setThreads(threads, selectedThreadId) {
    this.threads = Array.isArray(threads) ? threads : [];
    if (selectedThreadId) this.selectedThreadId = selectedThreadId;
    $('#threadCount').textContent = this.i18n.t('tasks.count', { count: this.threads.length });
    this.#renderThreads();
    const selected = this.threads.find((thread) => thread.id === this.selectedThreadId);
    if (selected) this.#updateThreadHeader(selected);
  }

  setThread(thread, history = []) {
    this.selectedThreadId = thread.id;
    this.#updateThreadHeader(thread);
    this.#renderThreads();

    const lastAssistant = [...history].reverse().find((item) => item.role === 'assistant');
    const lastUser = [...history].reverse().find((item) => item.role === 'user');
    if (lastAssistant?.text) this.setDisplay(lastAssistant.text);
    else if (lastUser?.text) this.setDisplayKey('display.sent', { text: lastUser.text });
    else this.setDisplayKey('display.newTask', {}, true);
  }

  beginTurn() {
    this.responseText = '';
    this.setActivity('status.processing', true);
    this.setDisplayKey('display.waitingReply', {}, true);
  }

  appendAssistant(delta) {
    this.responseText += delta || '';
    if (this.responseText) this.setDisplay(this.responseText);
    else this.setDisplayKey('display.replying', {}, true);
    this.setActivity('status.generating', true);
  }

  finishAssistant(text) {
    if (text) {
      this.responseText = text;
      this.setDisplay(text);
    }
  }

  setTurnStatus(status, error) {
    const running = status === 'inProgress';
    $('#threadState').classList.toggle('active', running);
    if (running) {
      this.setActivity('status.running', true);
      return;
    }
    const keys = {
      completed: 'status.completed',
      interrupted: 'status.interrupted',
      failed: 'status.failed',
    };
    this.setActivity(keys[status] || 'status.ready', false);
    if (error) this.toast(error.message || String(error));
  }

  setActivity(key, running = false) {
    this.activityState = { key, running };
    const label = this.i18n.t(key);
    $('#activityLabel').textContent = running ? label : this.i18n.t('status.standby');
    $('#activityDetail').textContent = label;
    $('#liveDisplay').classList.toggle('running', running);
    $('.activity-card').classList.toggle('running', running);
  }

  setActivityForItem(type) {
    this.setActivity(ITEM_ACTIVITY_KEYS[type] || 'activity.default', true);
  }

  setVoice(listening, transcript = '') {
    this.voiceState = { listening, transcript };
    const voiceKey = $('#voiceKey');
    const display = $('#liveDisplay');
    voiceKey.classList.toggle('listening', listening);
    voiceKey.classList.toggle('pressed', listening);
    display.classList.toggle('listening', listening);

    if (listening) {
      if (!this.displayBeforeVoice) this.displayBeforeVoice = $('#displayMessage').textContent;
      $('#voiceLabel').textContent = this.i18n.t('voice.listening');
      $('#voiceHint').textContent = this.i18n.t('voice.releaseToTask');
      this.setActivity('status.listening', true);
      if (transcript) this.setDisplay(transcript);
      else this.setDisplayKey('voice.speak', {}, true);
    } else {
      $('#voiceLabel').textContent = this.i18n.t('voice.hold');
      $('#voiceHint').textContent = this.i18n.t('voice.release');
      if (!transcript && this.displayBeforeVoice) this.setDisplay(this.displayBeforeVoice);
      this.displayBeforeVoice = '';
    }
  }

  updateVoiceTranscript(text) {
    $('#voiceLabel').textContent = this.i18n.t(text ? 'voice.release' : 'voice.listening');
    if (text) this.setDisplay(text);
    else this.setDisplayKey('voice.speak', {}, true);
  }

  setDisplay(text, empty = false) {
    this.displayState = { text, empty };
    this.#writeDisplay(text, empty);
  }

  setDisplayKey(key, values = {}, empty = false) {
    this.displayState = { key, values, empty };
    this.#writeDisplay(this.i18n.t(key, values), empty);
  }

  setNetworkAddresses(addresses = [], currentOrigin = '') {
    this.networkState = { addresses, currentOrigin };
    const list = $('#addressList');
    list.replaceChildren();
    if (currentOrigin) {
      const current = document.createElement('code');
      current.textContent = `${this.i18n.t('settings.current')} · ${currentOrigin}`;
      list.append(current);
    }
    const preferred = [...addresses].sort((a, b) => Number(b.address.startsWith('100.')) - Number(a.address.startsWith('100.')));
    if (!preferred.length) preferred.push({ name: this.i18n.t('settings.local'), address: location.hostname });
    for (const entry of preferred) {
      const code = document.createElement('code');
      code.textContent = `${entry.name} · http://${entry.address}:${location.port || 4500}`;
      list.append(code);
    }
  }

  setFeedbackToggles({ sound, haptic }) {
    $('#soundToggle').classList.toggle('active', sound);
    $('#hapticToggle').classList.toggle('active', haptic);
  }

  openSheet(name) {
    this.closeSheets();
    const sheet = $(`#${name}Sheet`);
    if (!sheet) return;
    sheet.hidden = false;
    if (name === 'thread') setTimeout(() => $('#threadSearch').focus(), 120);
    if (name === 'composer') setTimeout(() => $('#composerInput').focus(), 120);
  }

  closeSheets() {
    document.querySelectorAll('.sheet-layer').forEach((sheet) => { sheet.hidden = true; });
  }

  clearComposer() {
    $('#composerInput').value = '';
  }

  showInteraction(interaction) {
    this.interaction = interaction;
    const key = interaction.kind === 'question' ? 'interaction.questionTitle' : 'interaction.approvalTitle';
    $('#interactionTitle').textContent = this.i18n.t(key);
    $('#interactionDetail').textContent = interaction.detail || '';
    const isQuestion = interaction.kind === 'question';
    $('#approvalActions').hidden = isQuestion;
    $('#questionSubmit').hidden = !isQuestion;
    const fields = $('#questionFields');
    fields.replaceChildren();
    if (isQuestion) this.#renderQuestions(interaction.questions || [], fields);
    $('#interactionLayer').hidden = false;
  }

  resolveInteraction(id) {
    if (!this.interaction || String(this.interaction.id) === String(id)) {
      this.interaction = null;
      $('#interactionLayer').hidden = true;
    }
  }

  showTaskNotice(thread) {
    if (!thread?.id) return;
    this.taskNoticeThread = thread;
    const title = thread.title || this.i18n.t('notice.fallbackTitle');
    const notice = $('#taskNotice');
    notice.dataset.threadId = thread.id;
    notice.setAttribute('aria-label', this.i18n.t('notice.aria', { title }));
    $('#taskNoticeTitle').textContent = title;
    notice.hidden = false;
    requestAnimationFrame(() => notice.classList.add('show'));
    clearTimeout(this.taskNoticeTimer);
    this.taskNoticeTimer = setTimeout(() => this.hideTaskNotice(), 12_000);
  }

  hideTaskNotice() {
    const notice = $('#taskNotice');
    notice.classList.remove('show');
    clearTimeout(this.taskNoticeTimer);
    setTimeout(() => {
      if (!notice.classList.contains('show')) notice.hidden = true;
    }, 220);
  }

  toast(message) {
    const toast = $('#toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => toast.classList.remove('show'), 2_200);
  }

  toastKey(key, values = {}) {
    this.toast(this.i18n.t(key, values));
  }

  #updateThreadHeader(thread) {
    const title = thread.title || this.i18n.t('tasks.untitled');
    $('#threadTitle').textContent = title;
    $('#threadFolder').textContent = thread.folder || 'Agent';
    $('#composerThread').textContent = title;
    $('#threadState').classList.toggle('active', thread.status === 'active');
  }

  #writeDisplay(text, empty) {
    const message = $('#displayMessage');
    const nearBottom = message.scrollHeight - message.scrollTop - message.clientHeight < 24;
    message.textContent = text || '';
    message.classList.toggle('empty', empty);
    if (nearBottom || empty) requestAnimationFrame(() => { message.scrollTop = message.scrollHeight; });
  }

  #renderThreads() {
    const list = $('#threadList');
    const query = $('#threadSearch').value.trim().toLocaleLowerCase(this.i18n.locale);
    const filtered = this.threads.filter((thread) => {
      const haystack = `${thread.title} ${thread.cwd} ${thread.folder}`.toLocaleLowerCase(this.i18n.locale);
      return !query || haystack.includes(query);
    });
    const fragment = document.createDocumentFragment();

    for (const thread of filtered) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'thread-item';
      button.classList.toggle('selected', thread.id === this.selectedThreadId);
      button.dataset.action = 'select-thread';
      button.dataset.threadId = thread.id;

      const status = document.createElement('span');
      status.className = `thread-item-status${thread.status === 'active' ? ' active' : ''}`;
      const copy = document.createElement('span');
      copy.className = 'thread-item-copy';
      const title = document.createElement('strong');
      title.textContent = thread.title || this.i18n.t('tasks.untitled');
      const folder = document.createElement('small');
      folder.textContent = thread.folder || thread.cwd || 'Agent';
      copy.append(title, folder);
      const time = document.createElement('time');
      time.textContent = this.#formatRelativeTime(thread.updatedAt);
      button.append(status, copy, time);
      fragment.append(button);
    }

    list.replaceChildren(fragment);
    if (!filtered.length) {
      const empty = document.createElement('div');
      empty.className = 'thread-empty';
      empty.textContent = this.i18n.t(query ? 'tasks.noMatch' : 'tasks.empty');
      list.append(empty);
    }
  }

  #renderQuestions(questions, container) {
    for (const question of questions) {
      const group = document.createElement('section');
      group.className = 'interaction-question';
      const title = document.createElement('strong');
      title.textContent = question.question || question.header;
      group.append(title);

      if (question.options?.length) {
        question.options.forEach((option, index) => {
          const label = document.createElement('label');
          const input = document.createElement('input');
          input.type = 'radio';
          input.name = question.id;
          input.value = option.label;
          input.required = true;
          if (index === 0) input.checked = true;
          label.append(input, document.createTextNode(option.label));
          group.append(label);
        });
      } else {
        const input = document.createElement('input');
        input.type = question.isSecret ? 'password' : 'text';
        input.name = question.id;
        input.required = true;
        group.append(input);
      }
      container.append(group);
    }
  }

  #submitQuestions() {
    if (!this.interaction) return;
    const data = new FormData($('#interactionForm'));
    const answers = {};
    for (const question of this.interaction.questions || []) answers[question.id] = data.get(question.id) || '';
    this.#emit('action', { action: 'answer-interaction', answers });
  }

  #refreshLanguage() {
    this.setConnection(this.connectionState);
    this.setThreads(this.threads, this.selectedThreadId);
    this.setActivity(this.activityState.key, this.activityState.running);
    this.setVoice(this.voiceState.listening, this.voiceState.transcript);
    this.setNetworkAddresses(this.networkState.addresses, this.networkState.currentOrigin);
    if (this.displayState.key) {
      this.#writeDisplay(this.i18n.t(this.displayState.key, this.displayState.values), this.displayState.empty);
    }
    if (this.taskNoticeThread) this.showTaskNotice(this.taskNoticeThread);
    this.#updateClock();
  }

  #formatRelativeTime(timestamp) {
    if (!timestamp) return '';
    const seconds = Math.max(0, Math.floor(Date.now() / 1_000 - timestamp));
    if (seconds < 60) return this.i18n.t('relative.now');
    if (seconds < 3_600) return this.i18n.t('relative.minutes', { count: Math.floor(seconds / 60) });
    if (seconds < 86_400) return this.i18n.t('relative.hours', { count: Math.floor(seconds / 3_600) });
    if (seconds < 604_800) return this.i18n.t('relative.days', { count: Math.floor(seconds / 86_400) });
    return new Intl.DateTimeFormat(this.i18n.locale, { month: 'short', day: 'numeric' }).format(new Date(timestamp * 1_000));
  }

  #updateClock() {
    $('#displayTime').textContent = new Intl.DateTimeFormat(this.i18n.locale, {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(new Date());
  }

  #emit(type, detail) {
    this.dispatchEvent(new CustomEvent(type, { detail }));
  }
}
