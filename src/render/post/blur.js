/**
 * OWNER: WP09 — 整文件替换。结算页两遍可分离高斯。
 * 骨架没有这条 pass。createBlur() 返回空操作，避免调用方崩掉。
 */
export function createBlur(_renderer) {
  return {
    /**
     * @param {number} _radiusPx
     */
    render(_radiusPx) {},
  };
}
