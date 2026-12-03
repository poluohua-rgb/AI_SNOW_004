/**
 * 冻结时钟（WP00）。模拟时间只来自 tick / t，不读 Date 或 performance。
 *
 * FixedClock 同时做两件事：
 * 1. 记录当前 tick（和 world.tick 对齐，seek 之后要 sync）。
 * 2. 用累加器把“播放用的 dt”换成整数个 tick。累加器不是模拟状态，
 *    capture 模式不调用 consume。
 *
 * t = tick / hz。默认 60 Hz。视频一帧 = 2 tick。
 */

export class FixedClock {
  /**
   * @param {number} [hz]
   */
  constructor(hz = 60) {
    this.hz = hz;
    this.tick = 0;
    this.acc = 0;
  }

  get t() {
    return this.tick / this.hz;
  }

  /** 把时钟拨到 round(t * hz)，并清掉播放累加器。 */
  seek(time) {
    this.tick = Math.max(0, Math.round(time * this.hz));
    this.acc = 0;
    return this.tick;
  }

  /** 与 world.tick 对齐，不动累加器以外的模拟。 */
  sync(tick) {
    this.tick = tick;
    this.acc = 0;
  }

  step(n = 1) {
    this.tick += n;
    return this.tick;
  }

  /**
   * 把一段播放时间换成要跑的 tick 数。不改 this.tick。
   * 余数留在 acc 里，所以多次调用不会丢时间。
   * dt 单位是秒，speed 是回放倍率。单帧最多 maxTicks，避免卡顿后跳完整段。
   * 模拟 tick 由 world.step() 增加，播完一批后用 mirror() 对齐。
   * @returns {number}
   */
  consume(dt, speed = 1, maxTicks = this.hz * 4) {
    if (!(dt > 0) || !(speed > 0)) return 0;
    this.acc += dt * speed;
    const step = 1 / this.hz;
    let n = 0;
    while (this.acc >= step && n < maxTicks) {
      this.acc -= step;
      n += 1;
    }
    return n;
  }

  /** 只改 tick，保留播放余数。 */
  mirror(tick) {
    this.tick = tick;
  }
}
