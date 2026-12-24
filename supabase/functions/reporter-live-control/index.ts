import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
const enc=new TextEncoder();
function b64(bytes:Uint8Array){let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s).replace(/=/g,'').replace(/\\+/g,'-').replace(/\\//g,'_');}
const part=(v:unknown)=>b64(enc.encode(JSON.stringify(v)));
async function sign(key:string,secret:string,claims:Record<string,unknown>){const h=part({alg:'HS256',typ:'JWT'}),p=part(claims),k=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']),s=await crypto.subtle.sign('HMAC',k,enc.encode(h+'.'+p));return h+'.'+p+'.'+b64(new Uint8Array(s));}
async function removeParticipant(base:string,token:string,room:string,identity:string){const u=base.replace(/^wss:/,'https:').replace(/^ws:/,'http:');const r=await fetch(u+'/twirp/livekit.RoomService/RemoveParticipant',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({room,identity})});if(!r.ok){const d=await r.json().catch(()=>({}));throw new Error(d.msg||'Could not disconnect reporter from LiveKit.');}}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});if(req.method!=='POST')return reply(405,{error:'Method not allowed.'});
 try{
  const bearer=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];if(!bearer)return reply(401,{error:'Sign in required.'});
  const url=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!,service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}}),{data:{user},error:ae}=await auth.auth.getUser(bearer);if(ae||!user)return reply(401,{error:'Invalid session.'});
  const {action,session_id}=await req.json();if(!['token','preview','disconnect'].includes(action)||typeof session_id!=='string')return reply(400,{error:'Invalid reporter action.'});
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:profile,error:pe}=await admin.from('profiles').select('role,additional_roles,stations,active').eq('id',user.id).maybeSingle();
  const roles=[profile?.role,...(profile?.additional_roles||[])],isManager=!!profile?.active&&roles.some(x=>['director','manager'].includes(x)),isReporter=!!profile?.active&&roles.includes('reporter');
  if(pe||!profile?.active)return reply(403,{error:'Active staff access required.'});
  const {data:session,error:se}=await admin.from('production_sessions').select('id,station,created_by,location,status').eq('id',session_id).maybeSingle();
  if(se||!session)return reply(404,{error:'Reporter connection request not found.'});
  if(action==='disconnect'){
   if(!isManager)return reply(403,{error:'Director or Manager access required.'});
  }else if(action==='preview'){
   if(!isManager)return reply(403,{error:'Director or Manager access required.'});
   if(session.status!=='connected')return reply(409,{error:'Reporter has not been approved for a live connection.'});
  }else{
   if(!isReporter||session.created_by!==user.id)return reply(403,{error:'Only the submitting reporter can publish this feed.'});
   if(session.status!=='connected'||!(profile.stations||[]).includes(session.station))return reply(403,{error:'Management approval and station assignment are required before going live.'});
  }
  const key=Deno.env.get('LIVEKIT_API_KEY'),secret=Deno.env.get('LIVEKIT_API_SECRET'),ws=Deno.env.get('LIVEKIT_URL');
  if(!key||!secret||!ws?.startsWith('wss://'))return reply(503,{error:'LiveKit service is not configured.'});
  const room='broadcasters-'+session.station,identity='reporter-'+session.id,now=Math.floor(Date.now()/1000);
  if(action==='disconnect'){
   const adminToken=await sign(key,secret,{iss:key,sub:'prime-society-reporter-control',nbf:now-5,exp:now+120,video:{room,roomAdmin:true}});
   try{await removeParticipant(ws,adminToken,room,identity);}catch(e){if(!(e instanceof Error&&/not found|does not exist/i.test(e.message)))throw e;}
   const {error}=await admin.from('production_sessions').update({status:'disconnected',updated_at:new Date().toISOString()}).eq('id',session.id);
   if(error)return reply(500,{error:'Reporter was removed, but the session status could not be updated.'});
   return reply(200,{ok:true,status:'disconnected'});
  }
  const monitor=action==='preview';
  const participant=monitor?'monitor-'+user.id+'-'+session.id:identity;
  const claims={iss:key,sub:participant,name:monitor?'Management preview':'Outside reporter',nbf:now-5,exp:now+300,video:{roomJoin:true,room,canPublish:!monitor,canPublishData:false,canSubscribe:true}};
  const token=await sign(key,secret,claims);
  return reply(200,{url:ws,token,identity:participant,room,location:session.location,station:session.station});
 }catch(e){return reply(500,{error:e instanceof Error?e.message:'Reporter live connection failed.'});}
});
