import { createClient } from "npm:@supabase/supabase-js@2";
import { SignJWT } from "npm:jose@5";

const cors = {"Access-Control-Allow-Origin":"*", "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods":"POST, OPTIONS"};
const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const stations=new Set(["mega_prime_radio","midul_pes_radio","mega_prime_tv"]);
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return reply(405,{error:"Method not allowed"});
 try{
  const auth=req.headers.get("Authorization")||"";
  const match=auth.match(/^Bearer (.+)$/i);
  if(!match)return reply(401,{error:"Sign in required"});
  const url=Deno.env.get("SUPABASE_URL")!, key=Deno.env.get("SUPABASE_ANON_KEY")!;
  const db=createClient(url,key,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:authError}=await db.auth.getUser(match[1]);
  if(authError||!user)return reply(401,{error:"Invalid session"});
  const body=await req.json().catch(()=>null);
  const station=body?.station;
  if(typeof station!=="string"||!stations.has(station))return reply(400,{error:"Invalid station"});
  const {data:p,error}=await db.from("profiles").select("role,additional_roles,stations,active").eq("id",user.id).maybeSingle();
  if(error||!p?.active||![p.role,...(p.additional_roles||[])].includes("broadcaster")||!(p.stations||[]).includes(station))return reply(403,{error:"Station access denied"});
  const apiKey=Deno.env.get("LIVEKIT_API_KEY"), secret=Deno.env.get("LIVEKIT_API_SECRET"), liveUrl=Deno.env.get("LIVEKIT_URL");
  if(!apiKey||!secret||!liveUrl||!liveUrl.startsWith("wss://"))return reply(503,{error:"Streaming service not configured"});
  const now=Math.floor(Date.now()/1000);
  const token=await new SignJWT({video:{roomJoin:true,room:"prime-broadcasters-"+station,canPublish:true,canPublishSources:["microphone"],canSubscribe:true,canPublishData:false}})
   .setProtectedHeader({alg:"HS256",typ:"JWT"}).setIssuer(apiKey).setSubject(user.id).setNotBefore(now-5).setExpirationTime(now+300).sign(new TextEncoder().encode(secret));
  return reply(200,{token,url:liveUrl});
 }catch{return reply(500,{error:"Could not issue room token"});}
});
