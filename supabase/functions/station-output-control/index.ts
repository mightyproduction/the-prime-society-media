import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
const stations=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
const enc=new TextEncoder();
function b64(bytes:Uint8Array){let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');}
const part=(v:unknown)=>b64(enc.encode(JSON.stringify(v)));
async function egressToken(key:string,secret:string){
 const now=Math.floor(Date.now()/1000),head=part({alg:'HS256',typ:'JWT'}),payload=part({iss:key,sub:'prime-society-output-control',nbf:now-5,exp:now+300,video:{roomRecord:true}});
 const signingKey=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const sig=await crypto.subtle.sign('HMAC',signingKey,enc.encode(head+'.'+payload));
 return head+'.'+payload+'.'+b64(new Uint8Array(sig));
}
async function lkCall(base:string,token:string,method:string,body:unknown){
 const response=await fetch(base.replace(/^wss:/,'https:').replace(/^ws:/,'http:')+'/twirp/livekit.Egress/'+method,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 const data=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(data.msg||data.message||'LiveKit egress request failed ('+response.status+').');
 return data;
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(req.method!=='POST')return reply(405,{error:'Method not allowed.'});
 try{
  const bearer=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if(!bearer)return reply(401,{error:'Sign in required.'});
  const supa=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!,service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const auth=createClient(supa,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await auth.auth.getUser(bearer);
  if(authError||!user)return reply(401,{error:'Your session is invalid. Sign in again.'});
  const body=await req.json(),station=body.station,action=body.action;
  if(!stations.includes(station)||!['start','stop','status'].includes(action))return reply(400,{error:'Invalid station or action.'});
  const admin=createClient(supa,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:profile,error:profileError}=await admin.from('profiles').select('role,additional_roles,stations,active').eq('id',user.id).maybeSingle();
  const roles=[profile?.role,...(profile?.additional_roles||[])];
  const isManagement=roles.some(role=>['director','manager'].includes(role));
  const isAssignedBroadcaster=roles.includes('broadcaster')&&(profile?.stations||[]).includes(station);
  if(profileError||!profile?.active||(!isManagement&&!isAssignedBroadcaster))return reply(403,{error:'An active broadcaster assigned to this station, Director, or Manager access is required.'});
  const {data:current,error:currentError}=await admin.from('station_output_sessions').select('*').eq('station',station).maybeSingle();
  if(currentError)return reply(500,{error:'Output session table is unavailable. Apply the station output migration.'});
  if(action==='status')return reply(200,{ok:true,status:current?.status==='active'?'active':'stopped'});
  const lkUrl=Deno.env.get('LIVEKIT_URL'),lkKey=Deno.env.get('LIVEKIT_API_KEY'),lkSecret=Deno.env.get('LIVEKIT_API_SECRET');
  if(!lkUrl||!lkKey||!lkSecret||!lkUrl.startsWith('wss://'))return reply(503,{error:'LiveKit server credentials are not configured.'});
  const envName=station==='mega_prime_radio'?'MEGA_PRIME_RADIO_RTMP_URL':station==='midul_pes_radio'?'MIDUL_PES_RADIO_RTMP_URL':'MEGA_PRIME_TV_RTMP_URL';
  const rtmp=Deno.env.get(envName);
  if(action==='start'){
   if(current?.status==='active')return reply(409,{error:'This station already has an active public output.'});
   const {data:settings,error:settingsError}=await admin.from('station_settings').select('stream_url').eq('station',station).maybeSingle();
   if(settingsError||!settings?.stream_url)return reply(400,{error:'Set the public listener HLS/HTTP URL in this station’s settings before going live.'});
   let playback:string;
   try{const u=new URL(settings.stream_url);if(!['https:','http:'].includes(u.protocol))throw new Error();playback=u.href;}catch{return reply(400,{error:'The public listener URL must be a valid HTTP or HTTPS URL.'});}
   if(!rtmp||!rtmp.startsWith('rtmp'))return reply(503,{error:'The server-side RTMP ingest destination is not configured for this station.'});
   const token=await egressToken(lkKey,lkSecret);
   let template:any;
   if(station==='mega_prime_tv'){
    const raw=Deno.env.get('TV_TEMPLATE_URL');
    if(!raw)return reply(503,{error:'Set the TV_TEMPLATE_URL secret to the deployed tv-output-template.html page.'});
    let templateUrl:URL;
    try{templateUrl=new URL(raw);if(templateUrl.protocol!=='https:')throw new Error();}catch{return reply(503,{error:'TV_TEMPLATE_URL must be a valid HTTPS URL to tv-output-template.html.'});}
    const layout=['studio-grid','reporter-side-by-side','reporter-full'].includes(body.layout)?body.layout:'studio-grid';
    let lower=typeof body.lower_third==='string'?body.lower_third.trim().slice(0,120):'';
    if(!lower){
     const {data:reporter}=await admin.from('production_sessions').select('location').eq('station','mega_prime_tv').eq('status','connected').order('updated_at',{ascending:false}).limit(1).maybeSingle();
     lower=typeof reporter?.location==='string'?reporter.location.trim().slice(0,120):'';
    }
    templateUrl.searchParams.set('tv_layout',layout);
    if(lower)templateUrl.searchParams.set('lower_third',lower);
    const programmeTitle=typeof body.programme_title==='string'?body.programme_title.trim().slice(0,100):'';
    const presenterName=typeof body.presenter_name==='string'?body.presenter_name.trim().slice(0,80):'';
    const ticker=typeof body.ticker==='string'?body.ticker.trim().slice(0,240):'';
    if(programmeTitle)templateUrl.searchParams.set('programme_title',programmeTitle);
    if(presenterName)templateUrl.searchParams.set('presenter_name',presenterName);
    if(ticker)templateUrl.searchParams.set('ticker',ticker);
    template={custom_base_url:templateUrl.href};
   }else template={audio_only:true};
   const reqBody={room_name:'broadcasters-'+station,template,outputs:[{stream:{protocol:'RTMP',urls:[rtmp]}}]};
   const started=await lkCall(lkUrl,token,'StartEgress',reqBody);
   if(!started.egress_id)return reply(502,{error:'LiveKit did not return an egress session ID.'});
   const record={station,egress_id:started.egress_id,status:'active',started_by:user.id,started_at:new Date().toISOString(),updated_at:new Date().toISOString()};
   const {error:saveError}=await admin.from('station_output_sessions').upsert(record,{onConflict:'station'});
   if(saveError){try{await lkCall(lkUrl,token,'StopEgress',{egress_id:started.egress_id});}catch{}return reply(500,{error:'Output started but session tracking failed. It was asked to stop; check LiveKit before retrying.'});}
   const {data:tx}=await admin.from('station_transmissions').select('id').eq('station',station).eq('status','on_air').maybeSingle();
   if(tx?.id)await admin.from('station_transmissions').update({stream_url:playback,started_by:user.id,started_at:new Date().toISOString(),ended_at:null}).eq('id',tx.id);
   else await admin.from('station_transmissions').insert({station,started_by:user.id,status:'on_air',stream_url:playback});
   return reply(200,{ok:true,status:'active',egress_id:started.egress_id});
  }
  if(!current||current.status!=='active'||!current.egress_id)return reply(409,{error:'No active public output is recorded for this station.'});
  const token=await egressToken(lkKey,lkSecret);
  await lkCall(lkUrl,token,'StopEgress',{egress_id:current.egress_id});
  const {error:saveError}=await admin.from('station_output_sessions').update({status:'stopped',updated_at:new Date().toISOString()}).eq('station',station);
  if(saveError)return reply(500,{error:'Egress stop was requested, but session status could not be saved.'});
  await admin.from('station_transmissions').update({status:'off_air',ended_at:new Date().toISOString()}).eq('station',station).eq('status','on_air');
  return reply(200,{ok:true,status:'stopped'});
 }catch(e){return reply(502,{error:e instanceof Error?e.message:'Unable to control station output.'});}
});
