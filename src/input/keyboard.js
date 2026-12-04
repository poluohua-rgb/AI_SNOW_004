/**
 * OWNER: WP08 — 整文件替换。
 * 方向键 / WASD。screenAxis() 返回 [右, 上]，大约 -1..1，还在屏幕空间。
 * 换成世界速度用 config/camera.js 的 screenAxesToWorld。
 */

export function createKeyboard(target = window) {
  const down = new Set();
  const onDown = (event) => {
    down.add(event.code);
  };
  const onUp = (event) => {
    down.delete(event.code);
  };
  const clear = () => down.clear();
  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);
  target.addEventListener('blur', clear);
  return {
    screenAxis() {
      const right = (down.has('ArrowRight') || down.has('KeyD') ? 1 : 0) - (down.has('ArrowLeft') || down.has('KeyA') ? 1 : 0);
      const up = (down.has('ArrowUp') || down.has('KeyW') ? 1 : 0) - (down.has('ArrowDown') || down.has('KeyS') ? 1 : 0);
      return [right, up];
    },
    dispose() {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      target.removeEventListener('blur', clear);
    },
  };
}
