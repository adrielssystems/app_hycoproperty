import { spawn } from 'child_process';
import {
  buildHikvisionLiveRtspUrl,
  getDvrConfigForProperty,
  verifyCctvAccess,
} from '@/lib/hikvisionUtils';
import { getFfmpegBinary } from '@/lib/mediaStorage';

export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(req: Request) {
  const { authorized } = await verifyCctvAccess();
  if (!authorized) {
    return new Response('Unauthorized CCTV access', { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const propertyId = searchParams.get('propertyId') || 'test';
  const channel = parseInt(searchParams.get('channel') || '1', 10);
  const hd = searchParams.get('hd') === '1';

  if (isNaN(channel) || channel < 1 || channel > 32) {
    return new Response('Invalid channel ID', { status: 400 });
  }

  const config = await getDvrConfigForProperty(propertyId);
  if (!config) {
    return new Response('DVR not configured', { status: 404 });
  }

  const rtspUrl = buildHikvisionLiveRtspUrl(config, channel, hd);
  const ffmpegBin = getFfmpegBinary();

  const args = [
    '-hide_banner',
    '-loglevel',
    'error',
    '-rtsp_transport',
    'tcp',
    '-fflags',
    'nobuffer',
    '-flags',
    'low_delay',
    '-i',
    rtspUrl,
    '-c:v',
    'copy',
    '-an',
    '-movflags',
    'frag_keyframe+empty_moov+default_base_moof',
    '-frag_duration',
    '250000',
    '-f',
    'mp4',
    'pipe:1',
  ];

  const proc = spawn(ffmpegBin, args, { stdio: ['ignore', 'pipe', 'pipe'] });

  const cleanup = () => {
    try {
      proc.kill('SIGTERM');
    } catch {
      // Ignore cleanup errors
    }
  };

  req.signal.addEventListener('abort', cleanup);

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
            console.warn(`FFmpeg live stream exited with code ${code}`);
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
      cleanup();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      'Content-Type': 'video/mp4',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
}
