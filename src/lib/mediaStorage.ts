import fs from 'fs';
import path from 'path';
import ffmpegStatic from 'ffmpeg-static';

export const MAX_IMAGE_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_VIDEO_BYTES = 500 * 1024 * 1024; // 500 MB

/**
 * Returns the persistent container storage root directory.
 * In Easypanel, mount a persistent Volume at `/app/storage` and set MEDIA_STORAGE_DIR=/app/storage.
 */
export function getMediaStorageDir(): string {
  const configured = process.env.MEDIA_STORAGE_DIR?.trim();
  if (configured) return path.resolve(configured);
  return path.resolve(process.cwd(), 'storage', 'media');
}

export function ensureMediaDirs(): {
  root: string;
  images: string;
  videos: string;
  tmp: string;
} {
  const root = getMediaStorageDir();
  const images = path.join(root, 'images');
  const videos = path.join(root, 'videos');
  const tmp = path.join(root, 'tmp');

  for (const dir of [root, images, videos, tmp]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
  return { root, images, videos, tmp };
}

export function getFfmpegBinary(): string {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH;
  }
  if (ffmpegStatic && fs.existsSync(ffmpegStatic)) {
    return ffmpegStatic;
  }
  return 'ffmpeg';
}

export function getWatermarkLogoPath(): string | null {
  const candidates = [
    path.resolve(process.cwd(), 'public', 'logosinfondopng_cropped.png'),
    path.resolve(process.cwd(), 'public', 'logosinfondopng.png'),
    path.resolve(process.cwd(), 'public', 'hyco_brand_logo.png'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}
