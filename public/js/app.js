import { Feedback } from './audio.js';
import { setupControls } from './controls.js';
import { I18n } from './i18n.js';
import { CodexSocket } from './socket.js';
import { Interface } from './ui.js';
import { VoiceInput } from './voice.js';

const STORAGE = {
  effort: 'threadWingEffort',
  thread: 'threadWingThread',
};

const i18n = new I18n();
const feedback = new Feedback();
const ui = new Interface({ i18n });
const socket = new CodexSocket({ i18n });
const voice = new VoiceInput({ i18n, language: i18n.speechLanguage });
let activeTurn = false;
let lastConnectionState = 'connecting';
const savedEffort = localStorage.getItem(STORAGE.effort) || 'high';

const controls = setupControls({
  feedback,
  i18n,
  onEffort: (effort) => {
    localStorage.setItem(STORAGE.effort, effort);
    socket.send('reasoning.set', { effort });
  },
});
controls.setEffort(savedEffort);

ui.setFeedbackToggles({ sound: feedback.soundEnabled, haptic: feedback.hapticEnabled });
document.addEventListener('pointerdown', () => feedback.unlock(), { once: true });

socket.addEventListener('state', ({ detail }) => {
  ui.setConnection(detail);
  if (detail.state === 'connected') {
    socket.send('client.ready', { preferredThreadId: localStorage.getItem(STORAGE.thread) });
    socket.send('reasoning.set', { effort: localStorage.getItem(STORAGE.effort) || 'high' });
    if (lastConnectionState !== 'connected') feedback.success();
  }
  if (detail.state === 'failed' && lastConnectionState === 'connected') feedback.error();
  lastConnectionState = detail.state;
});

socket.addEventListener('error', ({ detail }) => {
  ui.toast(detail.message);
  feedback.error();
});

socket.addEventListener('message', ({ detail: message }) => {
  switch (message.type) {
    case 'system.ready':
      break;
    case 'threads.data':
      ui.setThreads(message.threads, message.selectedThreadId);
      break;
    case 'thread.selected':
      ui.setThread(message.thread, message.history);
      localStorage.setItem(STORAGE.thread, message.thread.id);
      activeTurn = Boolean(message.activeTurnId);
      if (activeTurn) ui.setTurnStatus('inProgress');
      break;
    case 'thread.completed':
      ui.showTaskNotice(message.thread);
      if (message.thread?.id !== ui.selectedThreadId) feedback.success();
      break;
    case 'prompt.accepted':
      ui.closeSheets();
      ui.clearComposer();
      ui.beginTurn();
      activeTurn = true;
      break;
    case 'assistant.delta':
      ui.appendAssistant(message.delta);
      break;
    case 'assistant.final':
      ui.finishAssistant(message.text);
      break;
    case 'turn.status':
      activeTurn = message.status === 'inProgress';
      ui.setTurnStatus(message.status, message.error);
      if (message.status === 'completed') feedback.success();
      if (message.status === 'failed') feedback.error();
      break;
    case 'activity.changed':
      if (message.phase === 'started') ui.setActivityForItem(message.item.type);
      else if (activeTurn) ui.setActivity('status.continuing', true);
      break;
    case 'interaction.request':
      ui.showInteraction(message);
      feedback.keyDown(true);
      break;
    case 'interaction.resolved':
      ui.resolveInteraction(message.id);
      break;
    case 'reasoning.changed':
      controls.setEffort(message.effort);
      break;
    case 'system.error':
    case 'system.offline':
      ui.toast(message.message || i18n.t('toast.agentUnavailable'));
      feedback.error();
      break;
    default:
      break;
  }
});

ui.addEventListener('action', ({ detail }) => {
  switch (detail.action) {
    case 'new-thread':
      socket.send('thread.new');
      ui.setDisplayKey('display.creatingTask', {}, true);
      break;
    case 'threads':
      ui.openSheet('thread');
      break;
    case 'composer':
      ui.openSheet('composer');
      break;
    case 'settings':
      ui.openSheet('settings');
      break;
    case 'close-sheet':
      ui.closeSheets();
      break;
    case 'refresh-threads':
      socket.send('threads.refresh');
      ui.toastKey('toast.refreshing');
      break;
    case 'select-thread':
      socket.send('thread.select', { threadId: detail.threadId });
      ui.closeSheets();
      ui.setDisplayKey('display.loadingTask', {}, true);
      break;
    case 'open-completed-thread':
      socket.send('thread.select', { threadId: detail.threadId });
      ui.hideTaskNotice();
      ui.closeSheets();
      ui.setDisplayKey('display.loadingTask', {}, true);
      break;
    case 'toggle-language':
      i18n.toggle();
      voice.setLanguage(i18n.speechLanguage);
      feedback.tick();
      break;
    case 'composer-submit':
      socket.send('prompt.send', { text: detail.text });
      break;
    case 'review':
      socket.send('review.start');
      ui.beginTurn();
      break;
    case 'retry':
      socket.send('turn.retry');
      break;
    case 'stop':
      socket.send('turn.stop');
      break;
    case 'toggle-sound':
      feedback.setSound(!feedback.soundEnabled);
      ui.setFeedbackToggles({ sound: feedback.soundEnabled, haptic: feedback.hapticEnabled });
      break;
    case 'toggle-haptic':
      feedback.setHaptic(!feedback.hapticEnabled);
      ui.setFeedbackToggles({ sound: feedback.soundEnabled, haptic: feedback.hapticEnabled });
      break;
    case 'accept-interaction':
      resolveInteraction('accept');
      break;
    case 'accept-session':
      resolveInteraction('acceptForSession');
      break;
    case 'decline-interaction':
      resolveInteraction('decline');
      break;
    case 'answer-interaction':
      resolveInteraction(null, detail.answers);
      break;
    default:
      break;
  }
});

function resolveInteraction(decision, answers) {
  if (!ui.interaction) return;
  socket.send('interaction.resolve', {
    id: ui.interaction.id,
    decision,
    answers,
  });
  feedback.keyUp();
}

const voiceKey = document.querySelector('#voiceKey');
voiceKey.addEventListener('pointerdown', (event) => {
  event.preventDefault();
  voiceKey.setPointerCapture(event.pointerId);
  if (!voice.supported) {
    ui.toastKey('voice.unsupported');
    ui.openSheet('composer');
    feedback.error();
    return;
  }
  if (voice.start()) {
    ui.setVoice(true);
    feedback.voiceStart();
  }
});
voiceKey.addEventListener('pointerup', () => {
  if (!voice.listening) return;
  voice.stop();
  feedback.voiceEnd();
});
voiceKey.addEventListener('pointercancel', () => voice.stop());

voice.addEventListener('transcript', ({ detail }) => ui.updateVoiceTranscript(detail.text));
voice.addEventListener('end', ({ detail }) => {
  ui.setVoice(false, detail.text);
  if (!detail.text) ui.setActivity('等待指令', false);
});
voice.addEventListener('final', ({ detail }) => socket.send('prompt.send', { text: detail.text }));
voice.addEventListener('error', ({ detail }) => {
  ui.setVoice(false);
  ui.toast(detail.message);
  feedback.error();
});

window.addEventListener('keydown', (event) => {
  const editable = ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName);
  if (event.code === 'Space' && !editable && !event.repeat && voice.supported) {
    event.preventDefault();
    if (voice.start()) {
      ui.setVoice(true);
      feedback.voiceStart();
    }
  }
});
window.addEventListener('keyup', (event) => {
  if (event.code === 'Space' && voice.listening) {
    voice.stop();
    feedback.voiceEnd();
  }
});

fetch('./api/status')
  .then((response) => response.json())
  .then((status) => ui.setNetworkAddresses(status.addresses, status.currentOrigin))
  .catch(() => ui.setNetworkAddresses());

socket.connect();
