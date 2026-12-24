export function createOutput({getDb,getProfile,esc,refresh,getStations}){
 const ids=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 let sessions=[],busy='',notice='',loaded=false,owner='';
 const p=()=>getProfile(),allowed=()=>p()?.active&&['director','manager'].includes(p().role);
 const name=id=>getStations().find(s=>s.station===id)?.station_name||id;
 function view(){
  if(!allowed())return '<h1>Access denied</h1><a href="#portal">Staff portal</a>';
  return '<p><a href="#portal">Staff portal</a> · <a href="#manage">Management</a></p><h1>Public station output</h1><p>Start or stop the station's public stream. This sends the assigned broadcaster room to the configured RTMP ingest destination. Listener playback still requires a valid public HLS/HTTP stream URL in station settings.</p>'+
   (notice?'<p role="status" class="notice">'+esc(notice)+'</p>':'')+
   (!loaded?'<p>Loading output status…</p>':ids.map(id=>{const s=sessions.find(x=>x.station===id),active=s?.status==='active';return '<article><h2>'+esc(name(id))+'</h2><p>Status: <strong>'+(active?'OUTPUT LIVE':'STOPPED')+'</strong></p><p>'+(id==='mega_prime_tv'?'Video and audio from the TV collaboration room.':'Audio-only output from the radio collaboration room.')+'</p><button class="output-action" data-station="'+id+'" data-action="'+(active?'stop':'start')+'" '+(busy===id?'disabled':'')+'>'+(busy===id?'Please wait…':active?'Stop public output':'Start public output')+'</button></article>';}).join(''))+
   '<p><strong>Important:</strong> Public output uses server-side RTMP destination secrets. Never paste stream keys into this page or the public website.</p>';
 }
 async function load(){
  if(!allowed()||!getDb())return;
  const who=p().id;
  const {data,error}=await getDb().from('station_output_sessions').select('station,status,egress_id,started_at').order('started_at',{ascending:false});
  if(owner!==who)return;
  if(error){notice='Output status unavailable. Apply the station output migration first.';sessions=[];}
  else sessions=data||[];
  loaded=true;refresh();
 }
 async function bind(){
  if(!allowed()){loaded=false;sessions=[];owner='';return;}
  if(owner!==p().id){owner=p().id;loaded=false;sessions=[];}
  if(!loaded)await load();
  document.querySelectorAll('.output-action').forEach(button=>button.onclick=async()=>{
   if(!allowed()||busy)return;
   const station=button.dataset.station,action=button.dataset.action;
   busy=station;notice='';refresh();
   const {data,error}=await getDb().functions.invoke('station-output-control',{body:{action,station}});
   busy='';
   if(error||data?.error)notice=data?.error||error?.message||'Station output request failed.';
   else notice=action==='start'?'Public station output started.':'Public station output stopped.';
   await load();
  });
 }
 return {view,bind};
}
