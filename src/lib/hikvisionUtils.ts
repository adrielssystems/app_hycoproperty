import crypto from 'crypto';
import { cookies } from 'next/headers';
import { query } from '@/lib/db';

export interface DvrChannelInfo {
  id: number;
  name: string;
  enabled: boolean;
  resolution: string;
  videoFormat: string;
}

export interface DvrDeviceInfo {
  deviceName: string;
  model: string;
  serialNumber: string;
  firmwareVersion: string;
}

export interface DvrConnectionConfig {
  host: string;
  port: string;
  user: string;
  pass: string;
  source?: 'database' | 'env';
}

function getEncryptionKey(): Buffer {
  const secret = process.env.SESSION_SECRET || 'hyco-property-cctv-default-secret-2026';
  return crypto.createHash('sha256').update(secret).digest();
}

export function encryptDvrPassword(plainText: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptDvrPassword(cipherText: string): string {
  const parts = cipherText.split(':');
  if (parts.length !== 3) return cipherText;
  const [ivHex, tagHex, encHex] = parts;
  const key = getEncryptionKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(encHex, 'hex')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

export function getDvrConfig(): DvrConnectionConfig {
  return {
    host: process.env.CCTV_DVR_HOST || 'hyco34.dvrcam.info',
    port: process.env.CCTV_DVR_PORT || '80',
    user: process.env.CCTV_DVR_USER || 'test',
    pass: process.env.CCTV_DVR_PASS || 'Hh342026',
    source: 'env',
  };
}

export async function getDvrConfigForProperty(
  propertyId?: number | string
): Promise<DvrConnectionConfig | null> {
  if (!propertyId || propertyId === 'test' || propertyId === 0 || propertyId === '0') {
    return getDvrConfig();
  }

  const numericId = typeof propertyId === 'string' ? parseInt(propertyId, 10) : propertyId;
  if (!isNaN(numericId) && numericId > 0) {
    try {
      const rows = await query(
        `SELECT host, port, username, password_encrypted
         FROM property_dvr_configs
         WHERE property_id = $1 AND is_active = TRUE
         LIMIT 1`,
        [numericId]
      );
      if (rows && rows.length > 0) {
        return {
          host: rows[0].host,
          port: rows[0].port || '80',
          user: rows[0].username,
          pass: decryptDvrPassword(rows[0].password_encrypted),
          source: 'database',
        };
      }
      return null;
    } catch (err) {
      console.error('Failed to read property_dvr_configs:', err);
      return null;
    }
  }
  return null;
}

export async function verifyCctvAccess(): Promise<{ authorized: boolean; role?: string }> {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get('hyco_session');
    if (!sessionCookie?.value) return { authorized: false };
    const user = JSON.parse(sessionCookie.value);
    const allowedRoles = ['SUPER_ADMIN', 'ADMIN', 'PROPERTY_MANAGER', 'EMPLOYEE'];
    if (allowedRoles.includes(user.role)) {
      return { authorized: true, role: user.role };
    }
    return { authorized: false, role: user.role };
  } catch {
    return { authorized: false };
  }
}

export async function verifySuperAdminAccess(): Promise<{ authorized: boolean; role?: string }> {
  try {
    const cookieStore = await cookies();
    const sessionCookie = cookieStore.get('hyco_session');
    if (!sessionCookie?.value) return { authorized: false };
    const user = JSON.parse(sessionCookie.value);
    if (user.role === 'SUPER_ADMIN') {
      return { authorized: true, role: user.role };
    }
    return { authorized: false, role: user.role };
  } catch {
    return { authorized: false };
  }
}

function md5(str: string): string {
  return crypto.createHash('md5').update(str).digest('hex');
}

function parseDigestHeader(header: string): Record<string, string> {
  const params: Record<string, string> = {};
  const regex = /(\w+)=(?:"([^"]+)"|([^,\s]+))/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(header)) !== null) {
    params[match[1]] = match[2] ?? match[3];
  }
  return params;
}

/**
 * Performs an HTTP GET or POST against a Hikvision ISAPI endpoint using HTTP Digest Authentication.
 */
export async function fetchHikvisionIsapi(
  path: string,
  config: DvrConnectionConfig,
  timeoutMs = 8000,
  options?: { method?: 'GET' | 'POST'; body?: string; contentType?: string }
): Promise<Response> {
  const { host, port, user, pass } = config;
  const method = options?.method || 'GET';
  const baseUrl = `http://${host}${port && port !== '80' ? `:${port}` : ''}`;
  const url = `${baseUrl}${path}`;

  const controller1 = new AbortController();
  const timer1 = setTimeout(() => controller1.abort(), timeoutMs);

  let initialRes: Response;
  try {
    // Send challenge probe without body so Hikvision replies 401 Digest immediately
    initialRes = await fetch(url, {
      method,
      headers: options?.contentType ? { 'Content-Type': options.contentType } : undefined,
      signal: controller1.signal,
      cache: 'no-store',
    });
  } finally {
    clearTimeout(timer1);
  }

  if (initialRes.status !== 401) {
    return initialRes;
  }

  const wwwAuth = initialRes.headers.get('www-authenticate') || '';
  if (!wwwAuth.toLowerCase().startsWith('digest')) {
    const basicToken = Buffer.from(`${user}:${pass}`).toString('base64');
    return fetch(url, {
      method,
      headers: {
        Authorization: `Basic ${basicToken}`,
        ...(options?.contentType ? { 'Content-Type': options.contentType } : {}),
      },
      body: method === 'POST' ? options?.body : undefined,
      cache: 'no-store',
    });
  }

  const challenge = parseDigestHeader(wwwAuth);
  const realm = challenge.realm || '';
  const nonce = challenge.nonce || '';
  const qop = challenge.qop ? challenge.qop.split(',')[0].trim() : '';
  const nc = '00000001';
  const cnonce = crypto.randomBytes(8).toString('hex');

  const ha1 = md5(`${user}:${realm}:${pass}`);
  const ha2 = md5(`${method}:${path}`);
  const responseHash = qop
    ? md5(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`)
    : md5(`${ha1}:${nonce}:${ha2}`);

  const authParts = [
    `username="${user}"`,
    `realm="${realm}"`,
    `nonce="${nonce}"`,
    `uri="${path}"`,
    `response="${responseHash}"`,
  ];
  if (qop) {
    authParts.push(`qop=${qop}`, `nc=${nc}`, `cnonce="${cnonce}"`);
  }
  if (challenge.opaque) {
    authParts.push(`opaque="${challenge.opaque}"`);
  }

  const controller2 = new AbortController();
  const timer2 = setTimeout(() => controller2.abort(), timeoutMs);

  try {
    return await fetch(url, {
      method,
      headers: {
        Authorization: `Digest ${authParts.join(', ')}`,
        ...(options?.contentType ? { 'Content-Type': options.contentType } : {}),
      },
      body: method === 'POST' ? options?.body : undefined,
      signal: controller2.signal,
      cache: 'no-store',
    });
  } finally {
    clearTimeout(timer2);
  }
}

function extractXmlTag(xml: string, tag: string): string {
  const match = xml.match(new RegExp(`<${tag}[^>]*>([^<]*)</${tag}>`, 'i'));
  return match ? match[1].trim() : '';
}

export async function getDvrStatusAndChannels(
  propertyId?: number | string,
  configOverride?: DvrConnectionConfig
): Promise<{
  device: DvrDeviceInfo | null;
  channels: DvrChannelInfo[];
  source: string;
  notConfigured?: boolean;
}> {
  const config = configOverride || (await getDvrConfigForProperty(propertyId));
  if (!config) {
    return { device: null, channels: [], source: 'none', notConfigured: true };
  }

  const [devRes, chanRes] = await Promise.all([
    fetchHikvisionIsapi('/ISAPI/System/deviceInfo', config),
    fetchHikvisionIsapi('/ISAPI/System/Video/inputs/channels', config),
  ]);

  let device: DvrDeviceInfo | null = null;
  if (devRes.ok) {
    const devXml = await devRes.text();
    device = {
      deviceName: extractXmlTag(devXml, 'deviceName') || 'Hikvision DVR',
      model: extractXmlTag(devXml, 'model') || 'DS-7208HUHI-K2',
      serialNumber: extractXmlTag(devXml, 'serialNumber') || '',
      firmwareVersion: extractXmlTag(devXml, 'firmwareVersion') || '',
    };
  }

  const channels: DvrChannelInfo[] = [];
  if (chanRes.ok) {
    const chanXml = await chanRes.text();
    const blocks = chanXml.match(/<VideoInputChannel[\s\S]*?<\/VideoInputChannel>/gi) || [];
    for (const block of blocks) {
      const id = parseInt(extractXmlTag(block, 'id') || extractXmlTag(block, 'inputPort'), 10);
      if (!isNaN(id)) {
        channels.push({
          id,
          name: extractXmlTag(block, 'name') || `Camera 0${id}`,
          enabled: extractXmlTag(block, 'videoInputEnabled').toLowerCase() === 'true',
          resolution: extractXmlTag(block, 'resDesc') || '1080P30',
          videoFormat: extractXmlTag(block, 'videoFormat') || 'NTSC',
        });
      }
    }
  }

  return { device, channels, source: config.source || 'env' };
}

export async function fetchDvrSnapshot(
  channelId: number,
  hd = false,
  propertyId?: number | string
): Promise<{ buffer: ArrayBuffer; contentType: string } | null> {
  const config = await getDvrConfigForProperty(propertyId);
  if (!config) return null;
  const streamSuffix = hd ? '01' : '02';
  const path = `/ISAPI/Streaming/channels/${channelId}${streamSuffix}/picture`;
  const res = await fetchHikvisionIsapi(path, config, 8000);
  if (!res.ok) return null;
  const buffer = await res.arrayBuffer();
  const contentType = res.headers.get('content-type') || 'image/jpeg';
  return { buffer, contentType };
}

export interface DvrRecordingClip {
  id: string;
  trackId: number;
  startTime: string;
  endTime: string;
  playbackURI: string;
  durationSec: number;
}

function toHikvisionIsoTime(isoStr: string): string {
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return isoStr;
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

export function toCompactHikvisionTime(isoStr: string): string {
  const d = new Date(isoStr);
  if (isNaN(d.getTime())) return isoStr.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const yyyy = d.getUTCFullYear();
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mi = String(d.getUTCMinutes()).padStart(2, '0');
  const ss = String(d.getUTCSeconds()).padStart(2, '0');
  return `${yyyy}${mm}${dd}T${hh}${mi}${ss}Z`;
}

export async function searchDvrRecordings(
  propertyId: number | string | undefined,
  channelId: number,
  startIso: string,
  endIso: string
): Promise<{ clips: DvrRecordingClip[]; notConfigured?: boolean; error?: string }> {
  const config = await getDvrConfigForProperty(propertyId);
  if (!config) {
    return { clips: [], notConfigured: true, error: 'DVR not configured for this property' };
  }

  const startTime = toHikvisionIsoTime(startIso);
  const endTime = toHikvisionIsoTime(endIso);
  const trackIds = [channelId * 100 + 1];

  for (const trackId of trackIds) {
    const searchId = crypto.randomUUID().toUpperCase();
    const xmlBody = `<?xml version="1.0" encoding="utf-8"?>
<CMSearchDescription>
  <searchID>${searchId}</searchID>
  <trackList>
    <trackID>${trackId}</trackID>
  </trackList>
  <timeSpanList>
    <timeSpan>
      <startTime>${startTime}</startTime>
      <endTime>${endTime}</endTime>
    </timeSpan>
  </timeSpanList>
  <maxResults>40</maxResults>
  <searchResultPostion>0</searchResultPostion>
  <metadataList>
    <metadataDescriptor>//recordType.meta.std-cgi.com</metadataDescriptor>
  </metadataList>
</CMSearchDescription>`;

    try {
      const res = await fetchHikvisionIsapi('/ISAPI/ContentMgmt/search', config, 7000, {
        method: 'POST',
        body: xmlBody,
        contentType: 'application/xml',
      });

      if (!res.ok) continue;
      const xml = await res.text();
      const items = xml.match(/<searchMatchItem[\s\S]*?<\/searchMatchItem>/gi) || [];
      if (items.length === 0) continue;

      const clips: DvrRecordingClip[] = items.map((block, idx) => {
        const sTime = extractXmlTag(block, 'startTime') || startTime;
        const eTime = extractXmlTag(block, 'endTime') || endTime;
        const rawUri = extractXmlTag(block, 'playbackURI').replace(/&amp;/g, '&');
        const parsedStart = new Date(sTime).getTime();
        const parsedEnd = new Date(eTime).getTime();
        const durationSec =
          !isNaN(parsedStart) && !isNaN(parsedEnd) && parsedEnd > parsedStart
            ? Math.round((parsedEnd - parsedStart) / 1000)
            : 0;

        return {
          id: `${trackId}-${idx}-${sTime}`,
          trackId,
          startTime: sTime,
          endTime: eTime,
          playbackURI: rawUri,
          durationSec,
        };
      });

      return { clips };
    } catch {
      // Try fallback sub-track
    }
  }

  return { clips: [] };
}

export function buildHikvisionPlaybackRtspUrl(
  config: DvrConnectionConfig,
  channelId: number,
  startIso: string,
  endIso: string,
  playbackUri?: string
): string {
  const encodedUser = encodeURIComponent(config.user);
  const encodedPass = encodeURIComponent(config.pass);
  const rtspPort = process.env.CCTV_RTSP_PORT || '554';

  if (playbackUri && playbackUri.startsWith('rtsp://')) {
    try {
      const parsed = new URL(playbackUri);
      parsed.username = config.user;
      parsed.password = config.pass;
      // Always route RTSP through the configured public DVR host (NVR often returns internal LAN IP like 10.x.x.x)
      parsed.hostname = config.host;
      if (!parsed.port) {
        parsed.port = rtspPort;
      }
      return parsed.toString();
    } catch {
      // Fall through to constructed URL
    }
  }

  const trackId = channelId * 100 + 1;
  const startCompact = toCompactHikvisionTime(startIso);
  const endCompact = toCompactHikvisionTime(endIso);
  return `rtsp://${encodedUser}:${encodedPass}@${config.host}:${rtspPort}/Streaming/tracks/${trackId}?starttime=${startCompact}&endtime=${endCompact}`;
}

export function buildHikvisionLiveRtspUrl(
  config: DvrConnectionConfig,
  channelId: number,
  hd: boolean = false
): string {
  const encodedUser = encodeURIComponent(config.user);
  const encodedPass = encodeURIComponent(config.pass);
  const rtspPort = process.env.CCTV_RTSP_PORT || '554';
  const streamCode = hd ? 1 : 2;
  const streamId = channelId * 100 + streamCode;
  return `rtsp://${encodedUser}:${encodedPass}@${config.host}:${rtspPort}/Streaming/Channels/${streamId}`;
}

export async function getDvrMonthlyRecordingDays(
  propertyId: number | string | undefined,
  channelId: number,
  year: number,
  month: number
): Promise<{ recordedDays: number[]; notConfigured?: boolean }> {
  const config = await getDvrConfigForProperty(propertyId);
  if (!config) {
    return { recordedDays: [], notConfigured: true };
  }

  const trackId = channelId * 100 + 1;
  const xmlBody = `<?xml version="1.0" encoding="utf-8"?>
<trackDailyParam>
  <year>${year}</year>
  <monthOfYear>${month}</monthOfYear>
</trackDailyParam>`;

  try {
    const res = await fetchHikvisionIsapi(
      `/ISAPI/ContentMgmt/record/tracks/${trackId}/dailyDistribution`,
      config,
      7000,
      {
        method: 'POST',
        body: xmlBody,
        contentType: 'application/xml',
      }
    );

    if (!res.ok) return { recordedDays: [] };
    const xml = await res.text();
    const dayBlocks = xml.match(/<day>[\s\S]*?<\/day>/gi) || [];
    const recordedDays: number[] = [];
    for (const block of dayBlocks) {
      const hasRec = extractXmlTag(block, 'record').toLowerCase() === 'true';
      const dayNum = parseInt(extractXmlTag(block, 'dayOfMonth'), 10);
      if (hasRec && !isNaN(dayNum)) {
        recordedDays.push(dayNum);
      }
    }
    return { recordedDays };
  } catch {
    return { recordedDays: [] };
  }
}
