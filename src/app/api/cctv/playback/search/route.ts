import { NextResponse } from 'next/server';
import { searchDvrRecordings, verifyCctvAccess } from '@/lib/hikvisionUtils';

export async function POST(req: Request) {
  const { authorized } = await verifyCctvAccess();
  if (!authorized) {
    return NextResponse.json({ success: false, error: 'Unauthorized CCTV access' }, { status: 403 });
  }

  try {
    const body = await req.json();
    const { propertyId = 'test', channel, startTime, endTime } = body;
    const channelNum = parseInt(String(channel || '1'), 10);

    if (isNaN(channelNum) || channelNum < 1 || channelNum > 32) {
      return NextResponse.json({ success: false, error: 'Invalid channel ID' }, { status: 400 });
    }

    if (!startTime || !endTime) {
      return NextResponse.json(
        { success: false, error: 'startTime and endTime are required' },
        { status: 400 }
      );
    }

    const result = await searchDvrRecordings(propertyId, channelNum, startTime, endTime);
    if (result.notConfigured) {
      return NextResponse.json(
        { success: false, error: result.error || 'DVR not configured', clips: [] },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      channel: channelNum,
      clips: result.clips,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to search NVR recordings';
    return NextResponse.json({ success: false, error: msg, clips: [] }, { status: 500 });
  }
}
