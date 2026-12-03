/**
 * OWNER: WP12 — 整文件替换成架构 §5.4 的完整事件表。
 * 下面只有几条占位事件，用来让骨架回放能看见箭头、工具、水印和结算页。
 * 不要在这个占位表上补玩法。配额、售出、付费都由 WP12 写入。
 *
 * 轨迹路径是网站根上的 URL。WP01 写入 src/timeline/data/camera-track.json
 * 和 hero-track.json（本包不创建这两个文件）。缺文件时 loaders.js 用假轨迹。
 */

export default {
  meta: {
    duration: 77.667,
    fps: 30,
    simHz: 60,
    seed: 4004,
    audioDuration: 77.78,
  },
  tracks: {
    camera: 'src/timeline/data/camera-track.json',
    hero: 'src/timeline/data/hero-track.json',
    helpers: 'src/timeline/data/helper-tracks.json',
    customers: 'src/timeline/data/customers.json',
  },
  options: { padQuirk: false },
  events: [
    { t: 0.0, type: 'guide.target', target: 'fieldEntrance' },
    { t: 0.0, type: 'bgm', action: 'fadeIn', dur: 0.8, fromDb: -28.6, toDb: -19.9 },
    { t: 0.95, type: 'guide.target', target: null },
    { t: 0.95, type: 'tool.upgrade', actorIds: ['hero'], kind: 'scythe3' },
    { t: 16.5, type: 'watermark', side: 'right', fadeOut: 0.4, fadeInAt: 17.0 },
    { t: 45.0, type: 'watermark', side: 'left' },
    { t: 46.0, type: 'tool.upgrade', actorIds: ['hero'], kind: 'mower4' },
    { t: 72.2, type: 'endcard.start' },
  ],
};
