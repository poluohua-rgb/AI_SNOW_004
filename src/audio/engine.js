/**
 * OWNER: WP11 — 整文件替换。
 * createAudioEngine({ muted }) 在用户手势之后才能真正 resume AudioContext。
 * 骨架不发声。onEvent(name, payload) 是事件到音效的入口。
 */

export function createAudioEngine({ muted = false } = {}) {
  return {
    muted,
    setMuted(value) {
      this.muted = Boolean(value);
    },
    unlock() {},
    onEvent(_name, _payload) {},
  };
}
