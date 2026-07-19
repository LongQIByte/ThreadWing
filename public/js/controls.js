const EFFORTS = [
  { value: 'low', labelKey: 'effort.low', angle: -120 },
  { value: 'medium', labelKey: 'effort.medium', angle: -40 },
  { value: 'high', labelKey: 'effort.high', angle: 40 },
  { value: 'xhigh', labelKey: 'effort.xhigh', angle: 120 },
];

export function setupControls({ feedback, i18n, onEffort }) {
  const dial = document.querySelector('#effortDial');
  let currentIndex = 2;
  let dragging = false;

  function setEffort(index, notify = true) {
    const normalized = Math.max(0, Math.min(EFFORTS.length - 1, index));
    if (normalized === currentIndex && notify) return;
    currentIndex = normalized;
    const effort = EFFORTS[currentIndex];
    dial.style.setProperty('--dial-angle', `${effort.angle}deg`);
    dial.setAttribute('aria-valuenow', String(currentIndex));
    document.querySelector('#effortLabel').textContent = i18n.t(effort.labelKey);
    document.querySelectorAll('.effort-range i').forEach((item, itemIndex) => {
      item.classList.toggle('active', itemIndex === currentIndex);
    });
    if (notify) {
      feedback.tick();
      onEffort(effort.value);
    }
  }

  function updateFromPointer(event) {
    const rect = dial.getBoundingClientRect();
    const x = event.clientX - rect.left - rect.width / 2;
    const y = event.clientY - rect.top - rect.height / 2;
    let angle = Math.atan2(y, x) * 180 / Math.PI + 90;
    angle = Math.max(-135, Math.min(135, angle));
    const index = Math.round((angle + 120) / 80);
    setEffort(index);
  }

  dial.addEventListener('pointerdown', (event) => {
    dragging = true;
    dial.classList.add('dragging');
    dial.setPointerCapture(event.pointerId);
    updateFromPointer(event);
  });
  dial.addEventListener('pointermove', (event) => {
    if (dragging) updateFromPointer(event);
  });
  dial.addEventListener('pointerup', () => {
    dragging = false;
    dial.classList.remove('dragging');
  });
  dial.addEventListener('pointercancel', () => {
    dragging = false;
    dial.classList.remove('dragging');
  });
  dial.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') setEffort(currentIndex + 1);
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') setEffort(currentIndex - 1);
  });

  document.querySelectorAll('.hardware-key').forEach((key) => {
    key.addEventListener('pointerdown', () => {
      key.classList.add('pressed');
      feedback.keyDown(key.classList.contains('key-stop'));
    });
    const release = () => {
      if (!key.classList.contains('pressed')) return;
      key.classList.remove('pressed');
      feedback.keyUp();
    };
    key.addEventListener('pointerup', release);
    key.addEventListener('pointercancel', release);
    key.addEventListener('pointerleave', release);
  });

  i18n.addEventListener('change', () => setEffort(currentIndex, false));
  setEffort(currentIndex, false);
  return { setEffort: (value) => setEffort(Math.max(0, EFFORTS.findIndex((item) => item.value === value)), false) };
}
