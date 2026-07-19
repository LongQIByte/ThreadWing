const STORAGE_KEY = 'threadWingLanguage';

const messages = {
  en: {
    'meta.title': 'ThreadWing · Agent Control Deck',
    'brand.aria': 'ThreadWing control deck',
    'language.chinese': '中文',
    'language.english': 'EN',
    'language.switchToChinese': 'Switch to Chinese',
    'language.switchToEnglish': 'Switch to English',
    'aria.switchTasks': 'Switch agent tasks',
    'aria.settings': 'Open settings',
    'aria.close': 'Close',
    'aria.refreshTasks': 'Refresh tasks',
    'aria.openComposer': 'Open text input',
    'aria.voice': 'Hold for voice input',
    'aria.reasoning': 'Reasoning effort',
    'aria.deck': 'ThreadWing agent control deck',
    'aria.quickControls': 'Quick controls',
    'aria.liveOutput': 'Live agent output',
    'aria.reasoningControls': 'Reasoning controls',
    'connection.connecting': 'Connecting',
    'connection.connected': 'Connected',
    'connection.failed': 'Offline',
    'connection.noteConnected': 'Live WebSocket link: {url}',
    'connection.noteConnecting': 'Connecting to Mac: {url}',
    'connection.noteFailed': 'Mac link is temporarily offline: {url}',
    'actions.newTask': 'New task',
    'actions.tasks': 'Tasks',
    'actions.type': 'Type',
    'actions.review': 'Review',
    'actions.retry': 'Retry',
    'actions.stop': 'Stop',
    'display.initial': 'Connected to your Mac. Hold the voice key or open text input to guide your agent.',
    'display.newTask': 'This is a new task. Hold the voice key or tap Type to begin.',
    'display.creatingTask': 'Creating a new task…',
    'display.loadingTask': 'Loading task history…',
    'display.waitingReply': 'Waiting for the agent…',
    'display.replying': 'Writing a response…',
    'display.sent': 'Sent: {text}',
    'status.standby': 'Standby',
    'status.ready': 'Ready',
    'status.processing': 'Agent is working',
    'status.running': 'Agent is running',
    'status.generating': 'Generating response',
    'status.continuing': 'Still working',
    'status.completed': 'Task completed',
    'status.interrupted': 'Task stopped',
    'status.failed': 'Run failed',
    'status.listening': 'Listening',
    'voice.hold': 'Hold to talk',
    'voice.release': 'Release to send',
    'voice.releaseToTask': 'Release to send to this task',
    'voice.listening': 'Listening…',
    'voice.speak': 'Speak now…',
    'voice.unsupported': 'Voice recognition is unavailable here. Text input is open instead.',
    'voice.permission': 'Allow microphone access to use voice input',
    'voice.noSpeech': 'No speech detected. Please try again.',
    'voice.network': 'Voice recognition is temporarily unavailable',
    'voice.failed': 'Voice recognition failed: {error}',
    'reasoning.title': 'Reasoning',
    'reasoning.fast': 'Fast',
    'reasoning.max': 'Max',
    'effort.low': 'Fast',
    'effort.medium': 'Balanced',
    'effort.high': 'Deep',
    'effort.xhigh': 'Max',
    'activity.title': 'Current status',
    'activity.reasoning': 'Thinking',
    'activity.commandExecution': 'Running command',
    'activity.fileChange': 'Editing files',
    'activity.mcpToolCall': 'Using a tool',
    'activity.webSearch': 'Searching',
    'activity.agentMessage': 'Writing response',
    'activity.plan': 'Planning',
    'activity.default': 'Working',
    'tasks.title': 'Agent tasks',
    'tasks.loading': 'Loading…',
    'tasks.count': 'Recent {count} tasks',
    'tasks.search': 'Search tasks or folders',
    'tasks.untitled': 'Untitled task',
    'tasks.empty': 'No agent tasks yet',
    'tasks.noMatch': 'No matching tasks',
    'composer.title': 'Send to agent',
    'composer.current': 'Current task',
    'composer.placeholder': 'Add a task, refine the request, or steer the agent while it is running…',
    'composer.shortcut': 'Send',
    'composer.send': 'Send',
    'settings.title': 'Device & feedback',
    'settings.subtitle': 'Phone and Mac connect directly over your LAN',
    'settings.address': 'Phone access addresses',
    'settings.current': 'Current',
    'settings.local': 'Local',
    'settings.loading': 'Loading…',
    'settings.sound': 'Key sounds',
    'settings.soundHint': 'Buttons, dial and status feedback',
    'settings.haptic': 'Haptic feedback',
    'settings.hapticHint': 'Vibrates on supported phones',
    'interaction.questionTitle': 'The agent needs your input',
    'interaction.approvalTitle': 'The agent needs approval',
    'interaction.decline': 'Decline',
    'interaction.session': 'Allow for task',
    'interaction.approve': 'Allow',
    'interaction.submit': 'Submit choice',
    'notice.completed': 'Task completed',
    'notice.open': 'Open task',
    'notice.fallbackTitle': 'Completed task',
    'notice.aria': 'Open completed task: {title}',
    'portrait.hint': 'Use ThreadWing in landscape',
    'toast.refreshing': 'Refreshing tasks',
    'toast.agentUnavailable': 'The agent is temporarily unavailable',
    'socket.invalidData': 'The Mac returned unreadable data',
    'socket.disconnected': 'The Mac connection was lost',
    'socket.notReady': 'The Mac is not connected yet. Please try again shortly.',
    'relative.now': 'now',
    'relative.minutes': '{count}m',
    'relative.hours': '{count}h',
    'relative.days': '{count}d',
  },
  zh: {
    'meta.title': 'ThreadWing · 智能体控制台',
    'brand.aria': 'ThreadWing 智能体控制台',
    'language.chinese': '中文',
    'language.english': 'EN',
    'language.switchToChinese': '切换到中文',
    'language.switchToEnglish': '切换到英文',
    'aria.switchTasks': '切换智能体任务',
    'aria.settings': '打开设置',
    'aria.close': '关闭',
    'aria.refreshTasks': '刷新任务',
    'aria.openComposer': '打开文字输入',
    'aria.voice': '按住进行语音输入',
    'aria.reasoning': '推理强度',
    'aria.deck': 'ThreadWing 智能体控制台',
    'aria.quickControls': '快捷控制',
    'aria.liveOutput': '智能体实时输出',
    'aria.reasoningControls': '推理控制',
    'connection.connecting': '连接中',
    'connection.connected': '已连接',
    'connection.failed': '未连接',
    'connection.noteConnected': 'WebSocket 实时连接：{url}',
    'connection.noteConnecting': '正在连接 Mac：{url}',
    'connection.noteFailed': 'Mac 连接暂时断开：{url}',
    'actions.newTask': '新任务',
    'actions.tasks': '任务',
    'actions.type': '输入',
    'actions.review': '审查',
    'actions.retry': '重试',
    'actions.stop': '停止',
    'display.initial': '已连接 Mac。按住语音键，或打开文字输入来控制智能体。',
    'display.newTask': '这是一个新任务。按住语音键，或点击“输入”开始。',
    'display.creatingTask': '正在创建新任务…',
    'display.loadingTask': '正在读取任务历史…',
    'display.waitingReply': '正在等待智能体回复…',
    'display.replying': '正在生成回复…',
    'display.sent': '已发送：{text}',
    'status.standby': '待命',
    'status.ready': '等待指令',
    'status.processing': '智能体正在处理',
    'status.running': '智能体正在运行',
    'status.generating': '正在生成回复',
    'status.continuing': '继续处理中',
    'status.completed': '任务已完成',
    'status.interrupted': '任务已停止',
    'status.failed': '执行失败',
    'status.listening': '语音输入中',
    'voice.hold': '按住说话',
    'voice.release': '松开后直接发送',
    'voice.releaseToTask': '松开发送到当前任务',
    'voice.listening': '正在聆听…',
    'voice.speak': '请说话…',
    'voice.unsupported': '当前浏览器不支持语音识别，已打开文字输入。',
    'voice.permission': '需要允许麦克风权限才能语音输入',
    'voice.noSpeech': '没有听清，请再说一次。',
    'voice.network': '语音识别网络暂不可用',
    'voice.failed': '语音识别失败：{error}',
    'reasoning.title': '推理强度',
    'reasoning.fast': '快速',
    'reasoning.max': '极深',
    'effort.low': '快速',
    'effort.medium': '均衡',
    'effort.high': '深度',
    'effort.xhigh': '极深',
    'activity.title': '当前状态',
    'activity.reasoning': '正在思考',
    'activity.commandExecution': '正在执行命令',
    'activity.fileChange': '正在修改文件',
    'activity.mcpToolCall': '正在调用工具',
    'activity.webSearch': '正在搜索',
    'activity.agentMessage': '正在回复',
    'activity.plan': '正在整理计划',
    'activity.default': '正在处理',
    'tasks.title': '智能体任务',
    'tasks.loading': '正在读取…',
    'tasks.count': '最近 {count} 个任务',
    'tasks.search': '搜索任务或目录',
    'tasks.untitled': '未命名任务',
    'tasks.empty': '还没有智能体任务',
    'tasks.noMatch': '没有匹配的任务',
    'composer.title': '发送给智能体',
    'composer.current': '当前任务',
    'composer.placeholder': '输入任务、补充要求，或在智能体运行时继续引导它…',
    'composer.shortcut': '发送',
    'composer.send': '发送',
    'settings.title': '设备与反馈',
    'settings.subtitle': '手机和 Mac 通过局域网直连',
    'settings.address': '手机访问地址',
    'settings.current': '当前',
    'settings.local': '本机',
    'settings.loading': '正在读取…',
    'settings.sound': '机械音效',
    'settings.soundHint': '按键、旋钮与状态反馈',
    'settings.haptic': '触感反馈',
    'settings.hapticHint': '在支持的手机上振动',
    'interaction.questionTitle': '智能体需要你的选择',
    'interaction.approvalTitle': '智能体需要确认',
    'interaction.decline': '拒绝',
    'interaction.session': '本次任务均允许',
    'interaction.approve': '允许',
    'interaction.submit': '提交选择',
    'notice.completed': '任务已完成',
    'notice.open': '打开任务',
    'notice.fallbackTitle': '已完成的任务',
    'notice.aria': '打开已完成任务：{title}',
    'portrait.hint': '请横屏使用 ThreadWing',
    'toast.refreshing': '正在刷新任务',
    'toast.agentUnavailable': '智能体暂时不可用',
    'socket.invalidData': 'Mac 返回了无法识别的数据',
    'socket.disconnected': '与 Mac 的连接已断开',
    'socket.notReady': 'Mac 尚未连接，请稍后再试。',
    'relative.now': '刚刚',
    'relative.minutes': '{count} 分钟',
    'relative.hours': '{count} 小时',
    'relative.days': '{count} 天',
  },
};

export class I18n extends EventTarget {
  constructor() {
    super();
    this.language = normalizeLanguage(localStorage.getItem(STORAGE_KEY));
  }

  get locale() {
    return this.language === 'zh' ? 'zh-CN' : 'en-US';
  }

  get speechLanguage() {
    return this.language === 'zh' ? 'zh-CN' : 'en-US';
  }

  t(key, values = {}) {
    const template = messages[this.language][key] || messages.en[key] || key;
    return template.replace(/\{(\w+)\}/g, (_, name) => values[name] ?? `{${name}}`);
  }

  toggle() {
    this.setLanguage(this.language === 'en' ? 'zh' : 'en');
  }

  setLanguage(language) {
    const next = normalizeLanguage(language);
    if (next === this.language) return;
    this.language = next;
    localStorage.setItem(STORAGE_KEY, next);
    this.apply();
    this.dispatchEvent(new CustomEvent('change', { detail: { language: next } }));
  }

  apply(root = document) {
    document.documentElement.lang = this.locale;
    document.title = this.t('meta.title');
    root.querySelectorAll('[data-i18n]').forEach((element) => {
      element.textContent = this.t(element.dataset.i18n);
    });
    root.querySelectorAll('[data-i18n-placeholder]').forEach((element) => {
      element.setAttribute('placeholder', this.t(element.dataset.i18nPlaceholder));
    });
    root.querySelectorAll('[data-i18n-aria]').forEach((element) => {
      element.setAttribute('aria-label', this.t(element.dataset.i18nAria));
    });
    const label = root.querySelector('#languageLabel');
    const toggle = root.querySelector('#languageToggle');
    if (label) label.textContent = this.t(this.language === 'en' ? 'language.chinese' : 'language.english');
    if (toggle) toggle.setAttribute('aria-label', this.t(this.language === 'en'
      ? 'language.switchToChinese'
      : 'language.switchToEnglish'));
  }
}

function normalizeLanguage(language) {
  return language === 'zh' ? 'zh' : 'en';
}
