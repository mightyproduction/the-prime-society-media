import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
});
const stations = ['mega_prime_radio', 'midul_pes_radio', 'mega_prime_tv'];
const enc = new TextEncoder();
function b64(bytes: Uint8Array) {
  let value = '';
  for (const byte of bytes) value += String.fromCharCode(byte);
  return btoa(value).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}
const part = (value: unknown) => b64(enc.encode(JSON.stringify(value)));
async function sign(key: string, secret: string, claims: Record<string, unknown>) {
  const header = part({ alg: 'HS256', typ: 'JWT' });
  const payload = part(claims);
  const signingKey = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', signingKey, enc.encode(header + '.' + payload));
  return header + '.' + payload + '.' + b64(new Uint8Array(signature));
}
async function listParticipants(ws: string, key: string, secret: string, room: string) {
  const now = Math.floor(Date.now() / 1000);
  const token = await sign(key, secret, {
    iss: key, sub: 'prime-society-live-check', nbf: now - 5, exp: now + 120,
    video: { roomJoin: true, room, roomAdmin: true }
  });
  const base = ws.replace(/^wss:/, 'https:').replace(/^ws:/, 'http:');
  const response = await fetch(base + '/twirp/livekit.RoomService/ListParticipants', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ room })
  });
  if (response.status === 404) return [];
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(detail.msg || 'Could not verify live station media.');
  }
  const result = await response.json();
  return Array.isArray(result.participants) ? result.participants : [];
}
function hasLiveMedia(participants: any[], station: string) {
  return participants.some(participant => {
    const identity = String(participant.identity || '');
    if (identity.startsWith('listener-') || identity.startsWith('monitor-') || identity.startsWith('egress-')) return false;
    const tracks = Array.isArray(participant.tracks) ? participant.tracks.filter((track: any) => track.muted !== true) : [];
    const hasAudio = tracks.some((track: any) => track.type === 'AUDIO' || track.type === 0);
    const hasVideo = tracks.some((track: any) => track.type === 'VIDEO' || track.type === 1);
    return station === 'mega_prime_tv' ? hasVideo : hasAudio;
  });
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed.' });
  try {
    const body = await req.json();
    const station = body.station;
    const mode = body.mode;
    if (!stations.includes(station) || !['broadcaster', 'listener'].includes(mode)) {
      return reply(400, { error: 'Invalid station or access mode.' });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    let identity = 'listener-' + crypto.randomUUID();
    let displayName = 'Station listener';
    let canPublish = false;
    let publicMetadata: Record<string, string> = {};

    const apiKey = Deno.env.get('LIVEKIT_API_KEY');
    const apiSecret = Deno.env.get('LIVEKIT_API_SECRET');
    const livekitUrl = Deno.env.get('LIVEKIT_URL');
    if (!apiKey || !apiSecret || !livekitUrl?.startsWith('wss://')) {
      return reply(503, { error: 'Live media service is not configured.' });
    }

    if (mode === 'listener') {
      const { data: transmission, error } = await admin
        .from('station_transmissions')
        .select('id, tv_layout, lower_third, programme_title, presenter_name, ticker, ticker_label')
        .eq('station', station)
        .eq('status', 'on_air')
        .order('started_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) return reply(500, { error: 'Could not check station status.' });
      if (!transmission) return reply(409, { error: 'This station is currently off air.' });

      const roomName = 'station-live-' + station;
      const participants = await listParticipants(livekitUrl, apiKey, apiSecret, roomName);
      if (!hasLiveMedia(participants, station)) {
        const now = new Date().toISOString();
        await admin.from('station_transmissions').update({ status: 'off_air', ended_at: now }).eq('id', transmission.id);
        await admin.from('station_output_sessions').upsert({ station, status: 'stopped', updated_at: now }, { onConflict: 'station' });
        return reply(409, { error: 'The station has no active programme audio/video at the moment.' });
      }
      let stationLogo = '';
      if (station === 'mega_prime_tv') {
        const { data: stationSettings } = await admin.from('station_settings')
          .select('logo_url').eq('station', station).maybeSingle();
        stationLogo = stationSettings?.logo_url || '';
        if (!stationLogo) {
          const { data: tvPage } = await admin.from('website_pages')
            .select('content').eq('slug', 'mega-prime-tv').eq('published', true).maybeSingle();
          stationLogo = tvPage?.content?.brand_logo || '';
        }
      }
      publicMetadata = {
        tv_layout: transmission.tv_layout || 'studio-grid',
        lower_third: transmission.lower_third || '',
        programme_title: transmission.programme_title || '',
        presenter_name: transmission.presenter_name || '',
        ticker: transmission.ticker || '',
        ticker_label: transmission.ticker_label || '',
        logo_url: stationLogo
      };
    } else {
      const bearer = req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
      if (!bearer) return reply(401, { error: 'Staff sign-in required.' });
      const auth = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false }
      });
      const { data: { user }, error: authError } = await auth.auth.getUser(bearer);
      if (authError || !user) return reply(401, { error: 'Invalid staff session.' });

      const { data: profile, error } = await admin
        .from('profiles')
        .select('full_name, role, additional_roles, stations, active')
        .eq('id', user.id)
        .maybeSingle();
      const roles = [profile?.role, ...(profile?.additional_roles || [])];
      const management = roles.some(role => ['director', 'manager'].includes(role));
      const broadcaster = roles.includes('broadcaster') || roles.includes('news_anchor');
      if (error || !profile?.active || (!management && !broadcaster) ||
          !(profile.stations || []).includes(station)) {
        return reply(403, { error: 'An active assigned broadcaster, news anchor, Director, or Manager is required for this station.' });
      }
      identity = user.id;
      displayName = profile.full_name || 'Broadcaster';
      canPublish = true;
    }

    const now = Math.floor(Date.now() / 1000);
    const header = part({ alg: 'HS256', typ: 'JWT' });
    const payload = part({
      iss: apiKey, sub: identity, name: displayName,
      nbf: now - 5, exp: now + 600,
      video: {
        roomJoin: true, room: 'station-live-' + station,
        canPublish, canSubscribe: true, canPublishData: false
      }
    });
    const signingKey = await crypto.subtle.importKey(
      'raw', enc.encode(apiSecret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
    );
    const signature = await crypto.subtle.sign(
      'HMAC', signingKey, enc.encode(header + '.' + payload)
    );
    return reply(200, {
      url: livekitUrl,
      token: header + '.' + payload + '.' + b64(new Uint8Array(signature)),
      expires_in: 600,
      mode,
      metadata: publicMetadata
    });
  } catch (error) {
    return reply(503, { error: error instanceof Error ? error.message : 'Unable to issue station media access.' });
  }
});
