import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...cors,'Content-Type':'application/json'}});
const roles=['broadcaster','reporter','news_anchor'];
const stations=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
const leaders=['director','manager'];
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:cors});
 if(req.method!=='POST')return reply(405,{error:'Method not allowed.'});
 try{
  const url=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!,service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];
  if(!token)return reply(401,{error:'Sign in required.'});
  const auth=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await auth.auth.getUser(token);
  if(authError||!user)return reply(401,{error:'Invalid session.'});
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:caller,error:ce}=await auth.from('profiles').select('role,active').eq('id',user.id).maybeSingle();
  if(ce||!caller?.active||!leaders.includes(caller.role))return reply(403,{error:'Management access required.'});
  const b=await req.json();
  const name=typeof b.full_name==='string'?b.full_name.trim():'';
  if(!name||name.length>120)return reply(400,{error:'Enter a valid full name.'});
  const biography=typeof b.biography==='string'?b.biography.trim():'';
  if(biography.length>1500)return reply(400,{error:'Biography must be 1,500 characters or fewer.'});
  let photoUrl:string|null=null;
  if(typeof b.photo_url==='string'&&b.photo_url.trim()){
   try{const parsed=new URL(b.photo_url.trim());if(parsed.protocol!=='https:')return reply(400,{error:'Profile photo must use a secure HTTPS link.'});photoUrl=parsed.toString();}
   catch{return reply(400,{error:'Enter a valid HTTPS profile photo link.'});}
  }
  const valid=(a:unknown,allowed:string[])=>Array.isArray(a)&&a.every(x=>typeof x==='string'&&allowed.includes(x))&&new Set(a).size===a.length;
  if(!valid(b.stations,stations)||!valid(b.additional_roles,roles))return reply(400,{error:'Invalid station or role assignment.'});
  if(b.action==='create'){
   if(!roles.includes(b.role)||typeof b.email!=='string'||typeof b.password!=='string'||b.password.length<12||b.password.length>128)return reply(400,{error:'Valid role, email and password of at least 12 characters required.'});
   const email=b.email.trim().toLowerCase();
   if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return reply(400,{error:'Invalid email.'});
   const {data,error}=await admin.auth.admin.createUser({email,password:b.password,email_confirm:true});
   if(error||!data.user)return reply(400,{error:error?.message||'Account creation failed.'});
   const {error:pe}=await admin.from('profiles').upsert({id:data.user.id,full_name:name,role:b.role,additional_roles:b.additional_roles.filter((x:string)=>x!==b.role),stations:b.stations,photo_url:photoUrl,biography,active:true},{onConflict:'id'});
   if(pe){const rollback=await admin.auth.admin.deleteUser(data.user.id);return reply(500,{error:rollback.error?`Profile creation failed (${pe.message}); account cleanup also failed (${rollback.error.message}). Contact the administrator.`:`Profile creation failed (${pe.message}); account creation was rolled back.`});}
   return reply(200,{ok:true,id:data.user.id});
  }
  if(b.action==='update'){
   if(typeof b.id!=='string'||!uuid.test(b.id))return reply(400,{error:'Invalid account.'});
   const {data:target,error}=await admin.from('profiles').select('id,role').eq('id',b.id).maybeSingle();
   if(error||!target)return reply(404,{error:'Account not found.'});
   const leader=leaders.includes(target.role);
   if(leader&&caller.role!=='director')return reply(403,{error:'Only the director may edit leadership assignments.'});
   const patch:Record<string,unknown>={full_name:name,stations:b.stations,additional_roles:b.additional_roles.filter((x:string)=>x!==target.role),photo_url:photoUrl,biography};
   if(!leader&&typeof b.active==='boolean')patch.active=b.active;
   const {error:ue}=await admin.from('profiles').update(patch).eq('id',b.id);
   if(ue)return reply(400,{error:ue.message});
   return reply(200,{ok:true});
  }
  return reply(400,{error:'Unknown action.'});
 }catch{return reply(500,{error:'Request could not be completed.'});}
});
