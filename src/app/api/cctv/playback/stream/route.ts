import { spawn } from 'child_process';
import {
  buildHikvisionPlaybackRtspUrl,
  getDvrConfigForProperty,
  verifyCctvAccess,
} from '@/lib/hikvisionUtils';
import { getFfmpegBinary } from '@/lib/mediaStorage';

export const maxDuration = 300;

export async function GET(req: Request) {
  const { authorized } = await verifyCctvAccess();
  if (!authorized) {
    return new Response('Unauthorized CCTV access', { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const propertyId = searchParams.get('propertyId') || 'test';
  const channel = parseInt(searchParams.get('channel') || '1', 10);
  const startTime = searchParams.get('startTime') || '';
  const endTime = searchParams.get('endTime') || '';
  const playbackUri = searchParams.get('playbackUri') || undefined;
  const download = searchParams.get('download') === '1';

  if (isNaN(channel) || channel < 1 || channel > 32) {
    return new Response('Invalid channel ID', { status: 400 });
  }
  if (!startTime || !endTime) {
    return new Response('startTime and endTime are required', { status: 400 });
  }

  const config = await getDvrConfigForProperty(propertyId);
  if (!config) {
    return new Response('DVR not configured', { status: 404 });
  }

  const rtspUrl = buildHikvisionPlaybackRtspUrl(
    config,
    channel,
    startTime,
    endTime,
    playbackUri
  );

  const ffmpegBin = getFfmpegBinary();
  const args = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-fflags',
    '+genpts',
    '-rtsp_transport',
    'tcp',
    '-i',
    rtspUrl,
    '-c:v',
    'copy',
    '-an',
    '-movflags',
    'frag_keyframe+empty_moov+default_base_moof',
    '-frag_duration',
    '500000',
    '-f',
    'mp4',
    'pipe:1',
  ];

  const proc = spawn(ffmpegBin, args, { stdio: ['ignore', 'pipe', 'pipe'] });

  req.signal.addEventListener('abort', () => {
    try {
      proc.kill('SIGTERM');
    } catch {
      // Ignore cleanup errors
    }
  });

  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      proc.stdout?.on('data', (chunk: Buffer) => {
        if (!closed) {
          controller.enqueue(new Uint8Array(chunk));
        }
      });

      proc.stdout?.on('end', () => {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // Ignore
          }
        }
      });

      proc.on('error', (err) => {
        if (!closed) {
          closed = true;
          controller.error(err);
        }
      });

      proc.on('close', (code) => {
        if (!closed) {
          closed = true;
          if (code && code !== 0) {
            console.warn(`FFmpeg playback exited with code ${code}`);
          }
          try {
            controller.close();
          } catch {
            // Ignore
          }
        }
      });
    },
    cancel() {
      try {
        proc.kill('SIGTERM');
      } catch {
        // Ignore
      }
    },
  });

  const headers: Record<string, string> = {
    'Content-Type': 'video/mp4',
    'Cache-Control': 'no-store, no-cache, must-revalidate',
  };

  if (download) {
    const safeDate = startTime.replace(/[:.]/g, '-').slice(0, 19);
    headers['Content-Disposition'] = `attachment; filename="CH${channel}-${safeDate}.mp4"`;
  }

  return new Response(stream, { status: 200, headers });
}
