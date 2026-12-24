import { Room, RoomEvent, Track } from 'livekit-client';

export function createProduction({getDb,getProfile,esc,refresh,getStations}){
 const ids=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 let room=null,station='',activeMode='',mic=null,camera=null,audioCtx=null,micGain=null,musicGain=null,musicEl=null,mixDestination=null,notice='',sessions=[],sessionsLoaded=false,monitorLoaded=false;
 const p=()=>getProfile(),roles=()=>p()?.active?[p().role,...(p().additional_roles||[])]:[];
 const manager=()=>roles().some(x=>['director','manager'].includes(x));
 const canBroadcast=()=>roles().includes('broadcaster');
 const canReport=()=>roles().includes('reporter');
 const assigned=id=>manager()||(p()?.stations||[]).includes(id);
 const name=id=>getStations().find(s=>s.station===id)?.station_name||id;
 const msg=()=>notice?'<p class="notice" role="status">'+esc(notice)+'</p>':'';
 function stopRoom(){const r=room;room=null;if(r)r.disconnect().catch(()=>{});}
 function stopRadio(){if(mic)mic.getTracks().forEach(t=>t.stop());mic=null;if(audioCtx)audioCtx.close().catch(()=>{});audioCtx=null;micGain=musicGain=null;mixDestination=null;if(musicEl){musicEl.pause();musicEl=null;}}
 function stopCamera(){if(camera)camera.getTracks().forEach(t=>t.stop());camera=null;document.querySelectorAll('#camera-preview video').forEach(v=>{v.srcObject=null;v.remove();});}
 function stop(){stopRoom();stopRadio();stopCamera();}
 async function connect(stationId){
  const {data,error}=await getDb().functions.invoke('broadcaster-room-token',{body:{station:stationId}});
  if(error||!data?.token||!data?.url)throw new Error(data?.error||'Broadcaster room service unavailable. Configure LiveKit.');
  const r=new Room({adaptiveStream:true,dynacast:true});
  r.on(RoomEvent.Disconnected,()=>{if(room===r){room=null;notice='Disconnected from the station production room.';refresh();}});
  await r.connect(data.url,data.token);room=r;station=stationId;return r;
 }
 function view(route){
  const [,mode,id]=route.split('/');
  let out='<p><a href="#portal">Staff portal</a></p>'+msg();
  if(mode==='radio'&&canBroadcast()){
   const sid=id||ids.find(x=>x!=='mega_prime_tv'&&assigned(x));if(!sid||sid==='mega_prime_tv'||!assigned(sid))return out+'<h1>Access denied</h1>';
   return out+'<h1>Quick Radio Studio</h1><h2>'+esc(name(sid))+'</h2><article><p>Programme mixer. Microphone and music have independent manual levels; there is no automatic ducking. Connect and publish this mix to the station room for public output.</p><label>Microphone<input id="radio-mic" type="range" min="0" max="100" value="80"></label><label>Music<input id="radio-music" type="range" min="0" max="100" value="60"></label><button id="radio-start">Connect and publish programme mix</button> <button id="radio-stop">Stop programme mix</button><p id="radio-state">Not connected.</p></article><article><h3>Music source</h3><input id="radio-file" type="file" accept="audio/*"><audio id="radio-audio" controls></audio><p>When a broadcaster is publishing, management can start public output from the management portal.</p></article>';
  }
  if(mode==='tv'&&canBroadcast()){
   if(!assigned('mega_prime_tv'))return out+'<h1>Access denied</h1>';
   return out+'<h1>Quick TV Studio</h1><h2>'+esc(name('mega_prime_tv'))+'</h2><article><div id="camera-preview"></div><button id="tv-camera">Connect and publish camera</button> <button id="tv-stop">Stop camera transmission</button><p>Camera and microphone are published to the station production room. Use HTTPS and allow camera/microphone access.</p></article><article><h3>Video upload preview</h3><input id="tv-file" type="file" accept="video/*"><video id="tv-upload-preview" controls playsinline style="max-width:100%"></video><p>Uploaded video is currently a local preview and is not inserted into the live programme.</p></article>';
  }
  if(mode==='reporter'&&(canReport()||canBroadcast()||manager())){
   const rows=sessions.filter(x=>manager()||x.created_by===p().id||assigned(x.station));
   return out+'<h1>Outside Broadcast Desk</h1><p>Request a live reporter connection for a station. Management approves or disconnects requests.</p><form id="report-request"><label>Station<select name="station">'+ids.filter(assigned).map(x=>'<option value="'+x+'">'+esc(name(x))+'</option>').join('')+'</select></label><label>Live from / location<input name="location" maxlength="120" required></label><label>Contribution link (optional)<input name="contribution_url" type="url"></label><button>Request connection</button></form><h2>Connections</h2>'+rows.map(x=>'<article><strong>'+esc(name(x.station))+'</strong><p>'+esc(x.location)+' · '+esc(x.status)+'</p>'+(manager()?'<button class="session-status" data-id="'+x.id+'" data-status="connected">Connect</button> <button class="session-status" data-id="'+x.id+'" data-status="disconnected">Disconnect</button>':'')+'</article>').join('');
  }
  if(mode==='monitor'&&manager())return out+'<h1>Management Live Monitor</h1><p>Operational status overview. It displays control-plane state, not a decoded programme preview.</p><div id="management-monitor"><p>Loading station status…</p></div>';
  return out+'<h1>Production workspace</h1><p>Access denied or workspace unavailable.</p>';
 }
 function bind(route){
  const [,mode,id]=route.split('/'),db=getDb();
  const valid=['radio','tv','reporter','monitor'].includes(mode)&&((mode==='radio'||mode==='tv')&&canBroadcast()||(mode==='reporter'&&(canReport()||canBroadcast()||manager()))||(mode==='monitor'&&manager()));
  if(!valid){if(activeMode)stop();activeMode='';return;}
  if(activeMode!==mode){stop();activeMode=mode;}
  if(!db)return;
  if(mode==='radio'){
   const start=document.querySelector('#radio-start');
   if(start)start.onclick=async()=>{
    start.disabled=true;notice='';
    try{
     stopRoom();stopRadio();const sid=id||ids.find(x=>x!=='mega_prime_tv'&&assigned(x));await connect(sid);
     mic=await navigator.mediaDevices.getUserMedia({audio:true});audioCtx=new AudioContext();await audioCtx.resume();
     const dest=audioCtx.createMediaStreamDestination(),source=audioCtx.createMediaStreamSource(mic);
     micGain=audioCtx.createGain();micGain.gain.value=Number(document.querySelector('#radio-mic')?.value||80)/100;
     source.connect(micGain);micGain.connect(dest);micGain.connect(audioCtx.destination);
     const a=document.querySelector('#radio-audio');
     if(a?.src){musicEl=a;const musicSource=audioCtx.createMediaElementSource(a);musicGain=audioCtx.createGain();musicGain.gain.value=Number(document.querySelector('#radio-music')?.value||60)/100;musicSource.connect(musicGain);musicGain.connect(dest);musicGain.connect(audioCtx.destination);await a.play().catch(()=>{});}
     mixDestination=dest;await room.localParticipant.publishTrack(dest.stream.getAudioTracks()[0],{name:'programme-mix',source:Track.Source.Microphone});
     document.querySelector('#radio-state').textContent='LIVE TO PRIVATE STATION ROOM · Management can now start public output.';
    }catch(e){stop();notice=e.message||'Could not publish the radio programme mix.';refresh();}
    finally{const b=document.querySelector('#radio-start');if(b)b.disabled=false;}
   };
   document.querySelector('#radio-mic')?.addEventListener('input',e=>{if(micGain)micGain.gain.value=Number(e.target.value)/100;});
   document.querySelector('#radio-music')?.addEventListener('input',e=>{if(musicGain)musicGain.gain.value=Number(e.target.value)/100;});
   const stopButton=document.querySelector('#radio-stop');if(stopButton)stopButton.onclick=()=>{stop();const x=document.querySelector('#radio-state');if(x)x.textContent='Programme mix stopped.';};
   document.querySelector('#radio-file')?.addEventListener('change',e=>{const f=e.target.files?.[0],a=document.querySelector('#radio-audio');if(f&&a){a.src=URL.createObjectURL(f);a.load();}});
  }
  if(mode==='tv'){
   const start=document.querySelector('#tv-camera');
   if(start)start.onclick=async()=>{
    start.disabled=true;notice='';
    try{
     stopRoom();stopCamera();await connect('mega_prime_tv');
     camera=await navigator.mediaDevices.getUserMedia({video:true,audio:true});
     const v=document.createElement('video');v.autoplay=true;v.muted=true;v.playsInline=true;v.srcObject=camera;v.style.maxWidth='100%';document.querySelector('#camera-preview').replaceChildren(v);
     for(const track of camera.getTracks())await room.localParticipant.publishTrack(track,{name:track.kind==='video'?'programme-camera':'programme-audio',source:track.kind==='video'?Track.Source.Camera:Track.Source.Microphone});
     notice='Camera and microphone are live in the TV production room. Management can now start public output.';refresh();
    }catch(e){stop();notice=e.message||'Camera/microphone permission unavailable.';refresh();}
    finally{const b=document.querySelector('#tv-camera');if(b)b.disabled=false;}
   };
   const stopButton=document.querySelector('#tv-stop');if(stopButton)stopButton.onclick=()=>{stop();notice='TV camera transmission stopped.';refresh();};
   document.querySelector('#tv-file')?.addEventListener('change',e=>{const f=e.target.files?.[0],v=document.querySelector('#tv-upload-preview');if(f&&v)v.src=URL.createObjectURL(f);});
  }
  if(mode==='reporter'){
   if(!sessionsLoaded){sessionsLoaded=true;db.from('production_sessions').select('*').order('created_at',{ascending:false}).then(({data,error})=>{sessions=data||[];if(error)notice=error.message;refresh();});}
   const f=document.querySelector('#report-request');if(f)f.onsubmit=async e=>{e.preventDefault();const d=new FormData(f),payload={station:d.get('station'),location:String(d.get('location')).trim(),contribution_url:d.get('contribution_url')||null,created_by:p().id,status:'requested'};const {error}=await db.from('production_sessions').insert(payload);notice=error?error.message:'Reporter connection request submitted.';if(!error){sessions=[];sessionsLoaded=false;}refresh();};
   document.querySelectorAll('.session-status').forEach(b=>b.onclick=async()=>{const {error}=await db.from('production_sessions').update({status:b.dataset.status,updated_at:new Date().toISOString()}).eq('id',b.dataset.id);notice=error?error.message:'Connection status updated.';refresh();});
  }
  if(mode==='monitor'&&!monitorLoaded){monitorLoaded=true;db.from('station_transmissions').select('station,status,started_at,stream_url').eq('status','on_air').then(async a=>{const b=await db.from('production_sessions').select('station,status,location,created_at').in('status',['requested','connected']);const el=document.querySelector('#management-monitor');if(el)el.innerHTML=ids.map(s=>'<article><h3>'+esc(name(s))+'</h3><p>'+((a.data||[]).find(x=>x.station===s)?.status||'OFF AIR')+'</p><p>Reporter links: '+(b.data||[]).filter(x=>x.station===s).map(x=>esc(x.location)+' ('+esc(x.status)+')').join(', ')+'</p></article>').join('');});}
 }
 return {view,bind,stop};
}
