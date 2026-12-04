/**
 * OWNER: WP08 — 整文件替换。
 * 左下角虚拟摇杆。sample() -> { active, axis: [右, 上] }，axis 是屏幕空间 -1..1。
 * capture 模式不要创建，避免挡截图。
 */

/** 摇杆行程短于这个值就当没推。app 的屏幕轴也用这一档。 */
export const STICK_DEADZONE = 0.2;

export function axisPastDeadzone(axis, deadzone = STICK_DEADZONE) {
  return Math.hypot(axis?.[0] ?? 0, axis?.[1] ?? 0) > deadzone;
}

export function createJoystick(parent, { enabled = true } = {}) {
  if (!enabled || !parent) {
    return { sample: () => ({ active: false, axis: [0, 0] }), dispose() {} };
  }
  const root = document.createElement('div');
  root.id = 'joystick';
  const knob = document.createElement('div');
  root.append(knob);
  const css = document.createElement('style');
  css.textContent = `
    #joystick { position: fixed; left: 24px; bottom: 24px; width: 120px; height: 120px;
      border: 2px solid rgba(255,255,255,.55); border-radius: 50%; touch-action: none; user-select: none; z-index: 5; }
    #joystick div { position: absolute; left: 40px; top: 40px; width: 40px; height: 40px;
      border-radius: 50%; background: rgba(255,255,255,.8); }
  `;
  document.head.append(css);
  parent.append(root);
  const state = { active: false, axis: [0, 0] };
  const listeners = new AbortController();
  const options = { signal: listeners.signal };
  let pointerId = null;
  const center = () => {
    const rect = root.getBoundingClientRect();
    return [rect.left + rect.width / 2, rect.top + rect.height / 2, rect.width / 2];
  };
  const move = (clientX, clientY) => {
    const [cx, cy, radius] = center();
    const dx = (clientX - cx) / radius;
    const dy = (cy - clientY) / radius;
    const len = Math.hypot(dx, dy) || 1;
    const scale = Math.min(1, len);
    state.axis = [(dx / len) * scale, (dy / len) * scale];
    knob.style.transform = `translate(${state.axis[0] * 32}px, ${-state.axis[1] * 32}px)`;
  };
  const start = (event) => {
    if (pointerId !== null || event.button !== 0) return;
    event.preventDefault();
    pointerId = event.pointerId;
    state.active = true;
    try {
      root.setPointerCapture(pointerId);
    } catch {
      // Embedded browsers can deny capture. Window events still reset the stick.
    }
    move(event.clientX, event.clientY);
  };
  const end = () => {
    const captured = pointerId;
    pointerId = null;
    state.active = false;
    state.axis = [0, 0];
    knob.style.transform = '';
    if (captured !== null && root.hasPointerCapture(captured)) root.releasePointerCapture(captured);
  };
  const endPointer = (event) => {
    if (event.pointerId === pointerId) end();
  };
  root.addEventListener('pointerdown', start, options);
  root.addEventListener('lostpointercapture', endPointer, options);
  window.addEventListener('pointermove', (event) => {
    if (event.pointerId !== pointerId) return;
    if (event.pointerType !== 'touch' && !(event.buttons & 1)) end();
    else move(event.clientX, event.clientY);
  }, options);
  window.addEventListener('pointerup', endPointer, options);
  window.addEventListener('pointercancel', endPointer, options);
  window.addEventListener('pointerout', (event) => {
    if (!event.relatedTarget && event.pointerId === pointerId && !root.hasPointerCapture(pointerId)) end();
  }, options);
  window.addEventListener('blur', end, options);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) end();
  }, options);
  return {
    sample: () => ({ active: state.active, axis: state.axis.slice() }),
    dispose() {
      listeners.abort();
      end();
      root.remove();
      css.remove();
    },
  };
}
