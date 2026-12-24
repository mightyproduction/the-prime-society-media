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
    if (!stations.includes(station) || !['start', 'stop', 'status'].includes(action)) {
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
    const isAssignedBroadcaster = roles.includes('broadcaster') && (profile?.stations || []).includes(station);
    if (profileError || !profile?.active || (!isManagement && !isAssignedBroadcaster)) {
      return reply(403, { error: 'An active assigned broadcaster, Director, or Manager is required.' });
    }

    const { data: current, error: currentError } = await admin
      .from('station_output_sessions')
      .select('station,status,started_at')
      .eq('station', station)
      .maybeSingle();
    if (currentError) return reply(500, { error: 'Output session table is unavailable.' });

    if (action === 'status') {
      return reply(200, { ok: true, status: current?.status === 'active' ? 'active' : 'stopped' });
    }

    const now = new Date().toISOString();
    if (action === 'start') {
      if (current?.status === 'active') {
        return reply(409, { error: 'This station is already marked ON AIR.' });
      }
      const { error: saveError } = await admin.from('station_output_sessions').upsert({
        station,
        egress_id: null,
        status: 'active',
        started_by: user.id,
        started_at: now,
        updated_at: now
      }, { onConflict: 'station' });
      if (saveError) return reply(500, { error: 'Could not save station output status.' });

      const { data: transmission, error: txError } = await admin
        .from('station_transmissions')
        .select('id')
        .eq('station', station)
        .eq('status', 'on_air')
        .maybeSingle();
      if (txError) return reply(500, { error: 'Could not update public station status.' });
      if (transmission?.id) {
        const { error } = await admin.from('station_transmissions').update({
          status: 'on_air',
          stream_url: null,
          started_by: user.id,
          started_at: now,
          ended_at: null
        }).eq('id', transmission.id);
        if (error) return reply(500, { error: 'Station was marked on air, but public status could not be refreshed.' });
      } else {
        const { error } = await admin.from('station_transmissions').insert({
          station,
          started_by: user.id,
          status: 'on_air',
          stream_url: null,
          started_at: now
        });
        if (error) return reply(500, { error: 'Could not create public station transmission status.' });
      }
      return reply(200, { ok: true, status: 'active', transport: 'livekit-webrtc' });
    }

    if (current?.status !== 'active') return reply(409, { error: 'This station is already OFF AIR.' });
    const { error: outputError } = await admin.from('station_output_sessions').update({
      status: 'stopped',
      updated_at: now
    }).eq('station', station);
    if (outputError) return reply(500, { error: 'Could not save station output stop status.' });

    const { error: txError } = await admin.from('station_transmissions').update({
      status: 'off_air',
      ended_at: now
    }).eq('station', station).eq('status', 'on_air');
    if (txError) return reply(500, { error: 'Station was stopped, but public status could not be updated.' });
    return reply(200, { ok: true, status: 'stopped', transport: 'livekit-webrtc' });
  } catch (error) {
    return reply(500, { error: error instanceof Error ? error.message : 'Unable to control station output.' });
  }
});
