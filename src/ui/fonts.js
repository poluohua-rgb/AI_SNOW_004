/**
 * OWNER: WP10 — 整文件替换。
 * 正式版从 assets/fonts/ 加载 Lilita One 和 Montserrat（OFL），再 document.fonts.ready。
 * 骨架没有字体文件，loadFonts() 直接完成，避免挡住 __replica.ready()。
 */

export const FAMILIES = Object.freeze({
  display: 'Lilita One',
  ui: 'Montserrat',
});

export async function loadFonts() {
  return { ready: true, families: [] };
}
