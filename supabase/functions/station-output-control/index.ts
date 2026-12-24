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
async function adminToken(key: string, secret: string, room: string) {
  const now = Math.floor(Date.now() / 1000);
  const header = part({ alg: 'HS256', typ: 'JWT' });
  const payload = part({
    iss: key, sub: 'prime-society-output-control',
    nbf: now - 5, exp: now + 120,
    video: { room, roomJoin: true, roomAdmin: true }
  });
  const signingKey = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', signingKey, enc.encode(header + '.' + payload));
  return header + '.' + payload + '.' + b64(new Uint8Array(signature));
}
async function listParticipants(ws: string, key: string, secret: string, room: string) {
  const token = await adminToken(key, secret, room);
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
async function markOffAir(admin: any, station: string, now: string) {
  const output = await admin.from('station_output_sessions')
    .upsert({ station, status: 'stopped', updated_at: now }, { onConflict: 'station' });
  if (output.error) throw new Error('Could not clear stale station output status.');
  const transmission = await admin.from('station_transmissions')
    .update({ status: 'off_air', ended_at: now })
    .eq('station', station).eq('status', 'on_air');
  if (transmission.error) throw new Error('Could not clear stale public transmission status.');
}

Deno.serve(async req => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'Method not allowed.' });
  try {
    const bearer = req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
    if (!bearer) return reply(401, { error: 'Sign in required.' });
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
    const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const auth = createClient(supabaseUrl, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: { user }, error: authError } = await auth.auth.getUser(bearer);
    if (authError || !user) return reply(401, { error: 'Your session is invalid. Sign in again.' });

    const body = await req.json();
    const station = body.station;
    const action = body.action;
    if (!stations.includes(station) || !['start', 'stop', 'status', 'update'].includes(action)) {
      return reply(400, { error: 'Invalid station or action.' });
    }

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: profile, error: profileError } = await admin
      .from('profiles')
      .select('role, additional_roles, stations, active')
      .eq('id', user.id)
      .maybeSingle();
    const roles = [profile?.role, ...(profile?.additional_roles || [])];
    const isManagement = roles.some(role => ['director', 'manager'].includes(role));
    const isAssignedBroadcaster = (roles.includes('broadcaster') || roles.includes('news_anchor')) && (profile?.stations || []).includes(station);
    if (profileError || !profile?.active || (!isManagement && !isAssignedBroadcaster)) {
      return reply(403, { error: 'An active assigned broadcaster or news anchor assigned to this station, Director, or Manager is required.' });
    }

    const now = new Date().toISOString();
    if (action === 'stop') {
      await markOffAir(admin, station, now);
      return reply(200, { ok: true, status: 'stopped', transport: 'livekit-webrtc' });
    }

    const livekitKey = Deno.env.get('LIVEKIT_API_KEY');
    const livekitSecret = Deno.env.get('LIVEKIT_API_SECRET');
    const livekitUrl = Deno.env.get('LIVEKIT_URL');
    if (!livekitKey || !livekitSecret || !livekitUrl?.startsWith('wss://')) {
      return reply(503, { error: 'Live media service is not configured.' });
    }

    const room = 'station-live-' + station;
    const participants = await listParticipants(livekitUrl, livekitKey, livekitSecret, room);
    const live = hasLiveMedia(participants, station);
    const { data: current, error: currentError } = await admin
      .from('station_output_sessions')
      .select('station, status, started_at')
      .eq('station', station)
      .maybeSingle();
    if (currentError) return reply(500, { error: 'Output session table is unavailable.' });
    const { data: transmission, error: txReadError } = await admin
      .from('station_transmissions')
      .select('id, status')
      .eq('station', station)
      .order('started_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (txReadError) return reply(500, { error: 'Could not read public station status.' });

    if (action === 'status') {
      if (!live || current?.status !== 'active' || transmission?.status !== 'on_air') {
        if (current?.status === 'active' || transmission?.status === 'on_air') await markOffAir(admin, station, now);
        return reply(200, { ok: true, status: 'stopped', has_live_media: live });
      }
      return reply(200, { ok: true, status: 'active', has_live_media: true });
    }

    if (action === 'update') {
      if (station !== 'mega_prime_tv') return reply(400, { error: 'Live graphics updates are only available for Mega Prime TV.' });
      if (!live || current?.status !== 'active' || transmission?.status !== 'on_air' || !transmission?.id) {
        return reply(409, { error: 'Mega Prime TV must be ON AIR before its headlines and graphics can be updated.' });
      }
      const layout = ['studio-grid', 'reporter-side-by-side', 'reporter-full'].includes(body.layout)
        ? body.layout : 'studio-grid';
      const lowerThird = typeof body.lower_third === 'string' ? body.lower_third.trim().slice(0, 120) : '';
      const programmeTitle = typeof body.programme_title === 'string' ? body.programme_title.trim().slice(0, 100) : '';
      const presenterName = typeof body.presenter_name === 'string' ? body.presenter_name.trim().slice(0, 80) : '';
      const ticker = typeof body.ticker === 'string' ? body.ticker.trim().slice(0, 240) : '';
      const tickerLabel = typeof body.ticker_label === 'string' ? body.ticker_label.trim().slice(0, 32) : '';
      const { error } = await admin.from('station_transmissions').update({
        tv_layout: layout, lower_third: lowerThird, programme_title: programmeTitle,
        presenter_name: presenterName, ticker, ticker_label: tickerLabel
      }).eq('id', transmission.id);
      if (error) return reply(500, { error: 'Could not update TV headlines and graphics.' });
      return reply(200, { ok: true, status: 'active', graphics_updated: true });
    }

    if (action === 'start') {
      if (!live) {
        if (current?.status === 'active' || transmission?.status === 'on_air') await markOffAir(admin, station, now);
        return reply(409, {
          error: station === 'mega_prime_tv'
            ? 'No live TV camera is publishing yet. Connect the TV Studio camera first.'
            : 'No live radio audio is publishing yet. Connect the Radio Studio microphone and programme mix first.'
        });
      }
      if (current?.status === 'active' && transmission?.status === 'on_air') {
        return reply(409, { error: 'This station is already ON AIR.' });
      }
      const layout = ['studio-grid', 'reporter-side-by-side', 'reporter-full'].includes(body.layout)
        ? body.layout : 'studio-grid';
      const lowerThird = typeof body.lower_third === 'string' ? body.lower_third.trim().slice(0, 120) : '';
      const programmeTitle = typeof body.programme_title === 'string' ? body.programme_title.trim().slice(0, 100) : '';
      const presenterName = typeof body.presenter_name === 'string' ? body.presenter_name.trim().slice(0, 80) : '';
      const ticker = typeof body.ticker === 'string' ? body.ticker.trim().slice(0, 240) : '';
      const tickerLabel = typeof body.ticker_label === 'string' ? body.ticker_label.trim().slice(0, 32) : '';

      const { error: saveError } = await admin.from('station_output_sessions').upsert({
        station, egress_id: null, status: 'active', started_by: user.id,
        started_at: now, updated_at: now
      }, { onConflict: 'station' });
      if (saveError) return reply(500, { error: 'Could not save station output status.' });

      const metadata = {
        status: 'on_air', stream_url: null, started_by: user.id, started_at: now, ended_at: null,
        tv_layout: layout, lower_third: lowerThird, programme_title: programmeTitle,
        presenter_name: presenterName, ticker, ticker_label: tickerLabel
      };
      if (transmission?.id) {
        const { error } = await admin.from('station_transmissions').update(metadata).eq('id', transmission.id);
        if (error) return reply(500, { error: 'Output is active, but public station metadata could not be saved.' });
      } else {
        const { error } = await admin.from('station_transmissions').insert({ station, ...metadata });
        if (error) return reply(500, { error: 'Could not create public station transmission status.' });
      }
      return reply(200, { ok: true, status: 'active', transport: 'livekit-webrtc', has_live_media: true });
    }

  } catch (error) {
    return reply(500, { error: error instanceof Error ? error.message : 'Unable to control station output.' });
  }
});
