import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), {
  status,
  headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
});
const stations = ['mega_prime_radio', 'midul_pes_radio', 'mega_prime_tv'];
const enc = new TextEncoder();
function b64(bytes: Uint8Array) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/=/g, '').replace(/\\+/g, '-').replace(/\\//g, '_');
}
const part = (v: unknown) => b64(enc.encode(JSON.stringify(v)));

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

    if (mode === 'listener') {
      const { data, error } = await admin
        .from('station_transmissions')
        .select('id')
        .eq('station', station)
        .eq('status', 'on_air')
        .maybeSingle();
      if (error) return reply(500, { error: 'Could not check station status.' });
      if (!data) return reply(409, { error: 'This station is currently off air.' });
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
      if (error || !profile?.active ||
          ![profile.role, ...(profile.additional_roles || [])].includes('broadcaster') ||
          !(profile.stations || []).includes(station)) {
        return reply(403, { error: 'Active broadcaster access for this station is required.' });
      }
      identity = user.id;
      displayName = profile.full_name || 'Broadcaster';
      canPublish = true;
    }

    const apiKey = Deno.env.get('LIVEKIT_API_KEY');
    const apiSecret = Deno.env.get('LIVEKIT_API_SECRET');
    const livekitUrl = Deno.env.get('LIVEKIT_URL');
    if (!apiKey || !apiSecret || !livekitUrl?.startsWith('wss://')) {
      return reply(503, { error: 'Live media service is not configured.' });
    }

    const now = Math.floor(Date.now() / 1000);
    const header = part({ alg: 'HS256', typ: 'JWT' });
    const payload = part({
      iss: apiKey,
      sub: identity,
      name: displayName,
      nbf: now - 5,
      exp: now + 600,
      video: {
        roomJoin: true,
        room: 'station-live-' + station,
        canPublish,
        canSubscribe: true,
        canPublishData: false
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
      mode
    });
  } catch {
    return reply(500, { error: 'Unable to issue station media access.' });
  }
});
