import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { spawn } from 'child_process';
import { Readable } from 'stream';
import { pipeline } from 'stream/promises';
import { NextRequest, NextResponse } from 'next/server';
import sharp from 'sharp';
import {
  ensureMediaDirs,
  getFfmpegBinary,
  getWatermarkLogoPath,
  MAX_IMAGE_BYTES,
  MAX_VIDEO_BYTES,
} from '@/lib/mediaStorage';
import { verifyLeaseAdminAccess } from '@/lib/leaseUtils';

export const runtime = 'nodejs';
export const maxDuration = 300; // Allow up to 5 minutes for large ~500 MB video transcoding

function runFfmpeg(args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const bin = getFfmpegBinary();
    const proc = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    proc.stderr?.on('data', (chunk) => {
      stderr += chunk.toString();
      if (stderr.length > 4000) stderr = stderr.slice(-4000);
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg exited with code ${code}: ${stderr.slice(-400)}`));
    });
  });
}

async function applyWatermarkAndConvertAvif(
  inputBuffer: Buffer,
  outputPath: string
): Promise<{ width: number; height: number; size: number }> {
  const baseImage = sharp(inputBuffer).rotate().resize(1920, 1080, {
    fit: 'inside',
    withoutEnlargement: true,
  });

  const baseBuffer = await baseImage.toBuffer();
  const meta = await sharp(baseBuffer).metadata();
  const imgWidth = meta.width || 1280;
  const imgHeight = meta.height || 720;

  const logoPath = getWatermarkLogoPath();
  let pipelineSharp = sharp(baseBuffer);

  if (logoPath) {
    const targetLogoWidth = Math.max(130, Math.min(340, Math.round(imgWidth * 0.2)));
    const pad = Math.max(16, Math.round(imgWidth * 0.025));

    // Create semi-transparent watermark overlay (78% opacity)
    const { data: wmData, info: wmInfo } = await sharp(logoPath)
      .resize({ width: targetLogoWidth, withoutEnlargement: true })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    for (let i = 3; i < wmData.length; i += 4) {
      wmData[i] = Math.round(wmData[i] * 0.78);
    }

    const watermarkPng = await sharp(wmData, {
      raw: { width: wmInfo.width, height: wmInfo.height, channels: 4 },
    })
      .png()
      .toBuffer();

    const left = Math.max(0, imgWidth - wmInfo.width - pad);
    const top = Math.max(0, imgHeight - wmInfo.height - pad);

    pipelineSharp = pipelineSharp.composite([
      {
        input: watermarkPng,
        left,
        top,
      },
    ]);
  }

  const avifInfo = await pipelineSharp
    .avif({ quality: 65, effort: 4 })
    .toFile(outputPath);

  return {
    width: avifInfo.width,
    height: avifInfo.height,
    size: avifInfo.size,
  };
}

export async function POST(req: NextRequest) {
  const auth = verifyLeaseAdminAccess(req);
  if (!auth.authorized) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status || 401 });
  }

  const dirs = ensureMediaDirs();
  const tempFilesToClean: string[] = [];

  try {
    const formData = await req.formData();
    const file = formData.get('file');
    const kindParam = String(formData.get('kind') || '').toLowerCase();

    if (!(file instanceof File)) {
      return NextResponse.json({ success: false, error: 'No media file provided.' }, { status: 400 });
    }

    const isVideo = kindParam === 'video' || file.type.startsWith('video/');
    const id = crypto.randomUUID();

    if (!isVideo) {
      if (file.size > MAX_IMAGE_BYTES) {
        return NextResponse.json(
          { success: false, error: 'Image exceeds 50 MB limit.' },
          { status: 413 }
        );
      }

      const inputBuffer = Buffer.from(await file.arrayBuffer());
      const outFilename = `${id}.avif`;
      const outPath = path.join(dirs.images, outFilename);

      const result = await applyWatermarkAndConvertAvif(inputBuffer, outPath);
      const savingsPercent = Math.max(
        0,
        Number((((file.size - result.size) / Math.max(1, file.size)) * 100).toFixed(1))
      );

      return NextResponse.json({
        success: true,
        kind: 'image',
        url: `/api/media/images/${outFilename}`,
        format: 'image/avif',
        originalSize: file.size,
        optimizedSize: result.size,
        savingsPercent,
        width: result.width,
        height: result.height,
        watermarked: true,
        fileName: outFilename,
      });
    }

    // Video processing (supports up to 500 MB -> H.264 MP4 faststart + AVIF poster)
    if (file.size > MAX_VIDEO_BYTES) {
      return NextResponse.json(
        { success: false, error: 'Video exceeds 500 MB limit.' },
        { status: 413 }
      );
    }

    const ext = path.extname(file.name) || '.mp4';
    const rawTmpPath = path.join(dirs.tmp, `${id}_raw${ext}`);
    const outMp4Name = `${id}.mp4`;
    const outMp4Path = path.join(dirs.videos, outMp4Name);
    const outPosterRawPath = path.join(dirs.tmp, `${id}_poster.png`);
    const outPosterAvifName = `${id}_poster.avif`;
    const outPosterAvifPath = path.join(dirs.images, outPosterAvifName);

    tempFilesToClean.push(rawTmpPath, outPosterRawPath);

    // Stream upload to disk to keep memory footprint minimal for ~500 MB files
    const nodeStream = Readable.fromWeb(file.stream() as unknown as import('stream/web').ReadableStream);
    await pipeline(nodeStream, fs.createWriteStream(rawTmpPath));

    // Transcode to crisp, streaming-optimized H.264 MP4 (1080p max, CRF 23, faststart)
    await runFfmpeg([
      '-y',
      '-i',
      rawTmpPath,
      '-vf',
      "scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2",
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '23',
      '-pix_fmt',
      'yuv420p',
      '-c:a',
      'aac',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      outMp4Path,
    ]);

    // Extract poster frame & convert to watermarked AVIF
    let posterUrl = '';
    try {
      await runFfmpeg(['-y', '-ss', '00:00:01', '-i', outMp4Path, '-vframes', '1', outPosterRawPath]);
      if (fs.existsSync(outPosterRawPath)) {
        const posterBuf = fs.readFileSync(outPosterRawPath);
        await applyWatermarkAndConvertAvif(posterBuf, outPosterAvifPath);
        posterUrl = `/api/media/images/${outPosterAvifName}`;
      }
    } catch {
      // Non-fatal if video is < 1s or poster extraction fails
    }

    const stat = fs.statSync(outMp4Path);
    const savingsPercent = Math.max(
      0,
      Number((((file.size - stat.size) / Math.max(1, file.size)) * 100).toFixed(1))
    );

    return NextResponse.json({
      success: true,
      kind: 'video',
      url: `/api/media/videos/${outMp4Name}`,
      posterUrl,
      format: 'video/mp4',
      codec: 'H.264 / AAC (faststart)',
      originalSize: file.size,
      optimizedSize: stat.size,
      savingsPercent,
      fileName: outMp4Name,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Media processing failed';
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  } finally {
    for (const tmp of tempFilesToClean) {
      if (fs.existsSync(tmp)) {
        try {
          fs.unlinkSync(tmp);
        } catch {
          // ignore cleanup failure
        }
      }
    }
  }
}
