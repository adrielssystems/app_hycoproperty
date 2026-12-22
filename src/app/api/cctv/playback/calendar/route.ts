import { NextResponse } from 'next/server';
import { getDvrMonthlyRecordingDays, verifyCctvAccess } from '@/lib/hikvisionUtils';

export async function GET(req: Request) {
  const { authorized } = await verifyCctvAccess();
  if (!authorized) {
    return NextResponse.json({ success: false, error: 'Unauthorized CCTV access' }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const propertyId = searchParams.get('propertyId') || 'test';
  const channel = parseInt(searchParams.get('channel') || '1', 10);
  const year = parseInt(searchParams.get('year') || String(new Date().getFullYear()), 10);
  const month = parseInt(searchParams.get('month') || String(new Date().getMonth() + 1), 10);

  if (isNaN(channel) || channel < 1 || channel > 32) {
    return NextResponse.json({ success: false, error: 'Invalid channel ID' }, { status: 400 });
  }
  if (isNaN(year) || isNaN(month) || month < 1 || month > 12) {
    return NextResponse.json({ success: false, error: 'Invalid year or month' }, { status: 400 });
  }

  try {
    const result = await getDvrMonthlyRecordingDays(propertyId, channel, year, month);
    return NextResponse.json({
      success: true,
      year,
      month,
      recordedDays: result.recordedDays,
    });
  } catch (error: unknown) {
    const msg = error instanceof Error ? error.message : 'Failed to load NVR calendar';
    return NextResponse.json({ success: false, error: msg, recordedDays: [] }, { status: 500 });
  }
}
