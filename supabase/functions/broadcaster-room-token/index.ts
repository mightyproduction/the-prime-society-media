// Deploy as broadcaster-room-token. Secrets are server-side only.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json','Cache-Control':'no-store'}});
const stations=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
const enc=new TextEncoder();
function b64(bytes:Uint8Array){let s='';for(const b of bytes)s+=String.fromCharCode(b);return btoa(s).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');}
const part=(v:unknown)=>b64(enc.encode(JSON.stringify(v)));
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(req.method!=='POST')return reply(405,{error:'Method not allowed.'});
 try{
  const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if(!token)return reply(401,{error:'Sign in required.'});
  const url=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!,service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const auth=createClient(url,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:ae}=await auth.auth.getUser(token);
  if(ae||!user)return reply(401,{error:'Invalid session.'});
  const body=await req.json();const station=body.station;
  if(!stations.includes(station))return reply(400,{error:'Invalid station.'});
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:p,error}=await admin.from('profiles').select('full_name,role,additional_roles,stations,active').eq('id',user.id).maybeSingle();
  if(error||!p?.active||![p.role,...(p.additional_roles||[])].includes('broadcaster')||!(p.stations||[]).includes(station))return reply(403,{error:'Broadcaster access required.'});
  const key=Deno.env.get('LIVEKIT_API_KEY'),secret=Deno.env.get('LIVEKIT_API_SECRET'),ws=Deno.env.get('LIVEKIT_URL');
  if(!key||!secret||!ws||!ws.startsWith('wss://'))return reply(503,{error:'Streaming service not configured.'});
  const now=Math.floor(Date.now()/1000);
  const payload=part({iss:key,sub:user.id,name:p.full_name,nbf:now-5,exp:now+300,video:{roomJoin:true,room:'broadcasters-'+station,canPublish:true,canSubscribe:true,canPublishData:false}});
  const head=part({alg:'HS256',typ:'JWT'});
  const signingKey=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const sig=await crypto.subtle.sign('HMAC',signingKey,enc.encode(head+'.'+payload));
  return reply(200,{url:ws,token:head+'.'+payload+'.'+b64(new Uint8Array(sig))});
 }catch{return reply(500,{error:'Unable to issue room access.'});}
});
