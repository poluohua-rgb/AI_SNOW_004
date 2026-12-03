/**
 * Export the replay as a 30 fps mp4 and a 1440×1280 side-by-side with the
 * reference video.
 *
 *   npm run render-video -- --run run-00
 *
 * out/video/<run>/replica.mp4 is the canvas alone.
 * out/compare/<run>/side-by-side.mp4 is reference | replica, 2330 frames,
 * 77.666… s. Two audio tracks start at the same sample: replica (default,
 * from renderAudioWav) and the original recording. A player can switch them.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderAudioWav } from '../src/audio/offline.js';
import { VIDEO_FPS } from '../src/config/units.js';
import { launchBrowser, listen, openCapturePage, recordFrames } from './capture.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const STORE = process.env.STORE_ROOT
  || '/cursor/stores/bc-ecb93037-4bc6-4fea-abdf-ec921925db95';
const DEFAULT_VIDEO = process.env.REF_VIDEO
  || path.join(STORE, 'uploads', 'AI_SNOW_004_c2c3.mp4');

export const VIDEO_FRAMES = 2330;

function parseArgs(argv) {
  const out = { run: 'run-00', port: 5173, refVideo: DEFAULT_VIDEO };
  for (let i = 2; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--run') out.run = argv[++i];
    else if (arg === '--port') out.port = Number(argv[++i]);
    else if (arg === '--ref-video') out.refVideo = argv[++i];
    else throw new Error(`unknown arg ${arg}`);
  }
  return out;
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (chunk) => {
      err += chunk.toString();
      if (err.length > 8000) err = err.slice(-8000);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exit ${code}\n${err}`));
    });
  });
}

function probe(file) {
  return new Promise((resolve, reject) => {
    const child = spawn('ffprobe', [
      '-v', 'error',
      '-show_entries', 'format=duration',
      '-show_entries', 'stream=codec_type,width,height,nb_frames,duration,start_time',
      '-of', 'json',
      file,
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (c) => { out += c; });
    child.stderr.on('data', (c) => { err += c; });
    child.on('close', (code) => {
      if (code !== 0) reject(new Error(err || `ffprobe ${code}`));
      else resolve(JSON.parse(out));
    });
  });
}

/**
 * Pipe canvas jpegs into replica.mp4, then stack the reference on the left.
 * `page` must already be a capture-mode page that has finished ready().
 */
export async function renderSideBySide({ page, run, refVideo = DEFAULT_VIDEO }) {
  const videoDir = path.join(root, 'out', 'video', run);
  const compareDir = path.join(root, 'out', 'compare', run);
  fs.mkdirSync(videoDir, { recursive: true });
  fs.mkdirSync(compareDir, { recursive: true });
  const replicaMp4 = path.join(videoDir, 'replica.mp4');
  const wavPath = path.join(videoDir, 'replica.wav');
  const sidePath = path.join(compareDir, 'side-by-side.mp4');

  const wav = Buffer.from(await renderAudioWav());
  fs.writeFileSync(wavPath, wav);

  const encoder = spawn('ffmpeg', [
    '-y',
    '-f', 'image2pipe',
    '-framerate', String(VIDEO_FPS),
    '-vcodec', 'mjpeg',
    '-i', 'pipe:0',
    '-an',
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-pix_fmt', 'yuv420p',
    '-r', String(VIDEO_FPS),
    '-movflags', '+faststart',
    replicaMp4,
  ], { stdio: ['pipe', 'ignore', 'pipe'] });
  let encoderErr = '';
  encoder.stderr.on('data', (chunk) => {
    encoderErr += chunk.toString();
    if (encoderErr.length > 4000) encoderErr = encoderErr.slice(-4000);
  });
  const encoderDone = new Promise((resolve, reject) => {
    encoder.on('error', reject);
    encoder.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`replica encode exit ${code}\n${encoderErr}`));
    });
  });

  let written = 0;
  await recordFrames(page, VIDEO_FRAMES, async (_i, jpeg) => {
    if (!encoder.stdin.write(jpeg)) {
      await new Promise((resolve) => encoder.stdin.once('drain', resolve));
    }
    written += 1;
    if (written % 100 === 0 || written === VIDEO_FRAMES) {
      console.log(`video ${written}/${VIDEO_FRAMES}`);
    }
  });
  encoder.stdin.end();
  await encoderDone;
  if (written !== VIDEO_FRAMES) throw new Error(`encoded ${written} frames, expected ${VIDEO_FRAMES}`);

  if (!fs.existsSync(refVideo)) {
    throw new Error(`reference video not found: ${refVideo}`);
  }
  // Left is the original, frame for frame. Right is the capture. Both audio
  // tracks are trimmed to the picture so neither starts late.
  await runFfmpeg([
    '-y',
    '-i', refVideo,
    '-i', replicaMp4,
    '-i', wavPath,
    '-filter_complex',
    [
      '[0:v]scale=720:1280:flags=neighbor,setsar=1,fps=30,trim=end_frame=2330,setpts=PTS-STARTPTS[l]',
      '[1:v]scale=720:1280:flags=neighbor,setsar=1,fps=30,setpts=PTS-STARTPTS[r]',
      '[l][r]hstack=inputs=2[v]',
    ].join(';'),
    '-map', '[v]',
    '-map', '2:a:0',
    '-map', '0:a:0',
    '-c:v', 'libx264',
    '-preset', 'veryfast',
    '-pix_fmt', 'yuv420p',
    '-r', '30',
    '-c:a', 'aac',
    '-b:a', '160k',
    '-shortest',
    '-metadata:s:a:0', 'title=replica',
    '-metadata:s:a:1', 'title=original',
    '-metadata:s:a:0', 'handler_name=replica',
    '-metadata:s:a:1', 'handler_name=original',
    '-disposition:a:0', 'default',
    '-disposition:a:1', '0',
    '-movflags', '+faststart',
    sidePath,
  ]);

  const info = await probe(sidePath);
  const video = (info.streams || []).find((s) => s.codec_type === 'video');
  const audios = (info.streams || []).filter((s) => s.codec_type === 'audio');
  const duration = Number(info.format?.duration ?? video?.duration ?? 0);
  const report = {
    path: sidePath,
    replica: replicaMp4,
    width: Number(video?.width ?? 0),
    height: Number(video?.height ?? 0),
    frames: Number(video?.nb_frames ?? 0),
    duration,
    audioTracks: audios.length,
    audioStart: audios.map((s) => Number(s.start_time ?? 0)),
  };
  console.log(`side-by-side ${report.width}x${report.height} ${report.duration.toFixed(3)}s tracks=${report.audioTracks}`);
  return report;
}

async function main() {
  const args = parseArgs(process.argv);
  const { server } = await listen(args.port);
  const browser = await launchBrowser();
  try {
    const address = server.address();
    const page = await openCapturePage(browser, address.port);
    await renderSideBySide({ page, run: args.run, refVideo: args.refVideo });
  } finally {
    await browser.close();
    server.close();
  }
}

const launchedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (launchedDirectly) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
