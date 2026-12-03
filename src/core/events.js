/**
 * 冻结事件总线（WP00）。
 *
 * const bus = new EventBus();
 * bus.on(Events.SALE, (payload) => { ... });
 * bus.emit(Events.SALE, { stationId, customerId, amount, t });
 *
 * emit 会把 { name, payload } 追加到 bus.log。seek 时 world.reset() 会 resetLog()。
 * 特效要做成 f(事件, t)，seek 之后按 log 重建，不要在监听器里攒不可复现的状态。
 */

export class EventBus {
  constructor() {
    /** @type {Map<string, Set<Function>>} */
    this._map = new Map();
    /** @type {{ name: string, payload: any }[]} */
    this.log = [];
  }

  /**
   * @param {string} name
   * @param {(payload: any) => void} fn
   * @returns {() => void} 取消订阅
   */
  on(name, fn) {
    let set = this._map.get(name);
    if (!set) {
      set = new Set();
      this._map.set(name, set);
    }
    set.add(fn);
    return () => this.off(name, fn);
  }

  off(name, fn) {
    const set = this._map.get(name);
    if (set) set.delete(fn);
  }

  /**
   * @param {string} name 用 contracts.Events 里的字符串
   * @param {object} [payload]
   */
  emit(name, payload) {
    this.log.push({ name, payload });
    const set = this._map.get(name);
    if (!set) return;
    for (const fn of [...set]) fn(payload);
  }

  resetLog() {
    this.log.length = 0;
  }

  clear() {
    this._map.clear();
    this.log.length = 0;
  }
}
