export function createProduction({getDb,getProfile,esc,refresh,getStations}){
 const ids=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 let mic=null,camera=null,audioCtx=null,micGain=null,musicGain=null,musicEl=null,station='',sessions=[],monitor=[],notice='',sessionsLoaded=false,monitorLoaded=false,activeMode='';
 const p=()=>getProfile(),roles=()=>p()?.active?[p().role,...(p().additional_roles||[])]:[];
 const manager=()=>roles().some(x=>['director','manager'].includes(x));
 const canBroadcast=()=>roles().includes('broadcaster');
 const canReport=()=>roles().includes('reporter');
 const assigned=id=>manager()||(p()?.stations||[]).includes(id);
 const name=id=>getStations().find(s=>s.station===id)?.station_name||id;
 const link=(r,t)=>'<a class="action" href="#production/'+r+'">'+esc(t)+'</a>';
 const msg=()=>notice?'<p class="notice" role="status">'+esc(notice)+'</p>':'';
 function stop(){if(mic)mic.getTracks().forEach(t=>t.stop());if(camera)camera.getTracks().forEach(t=>t.stop());mic=null;camera=null;if(audioCtx)audioCtx.close().catch(()=>{});audioCtx=null;micGain=musicGain=null;if(musicEl){musicEl.pause();musicEl.src='';musicEl=null;}document.querySelectorAll('#camera-preview video').forEach(v=>v.srcObject=null);}
 function view(route){
  const part=route.split('/'),mode=part[1],id=part[2]||'';
  let out='<p><a href="#portal">Staff portal</a></p>'+msg();
  if(mode==='radio'&&canBroadcast()){
   const sid=id||ids.find(x=>x!=='mega_prime_tv'&&assigned(x));if(!sid||sid==='mega_prime_tv'||!assigned(sid))return out+'<h1>Access denied</h1>';
   return out+'<h1>Quick Radio Studio</h1><h2>'+esc(name(sid))+'</h2><article><p>Manual mixer: microphone and music levels are independent. No automatic ducking.</p><label>Microphone<input id="radio-mic" type="range" min="0" max="100" value="80"></label><label>Music<input id="radio-music" type="range" min="0" max="100" value="60"></label><button id="radio-start">Start local mixer preview</button> <button id="radio-stop">Stop preview</button><p id="radio-state">Preview stopped.</p></article><article><h3>Music source</h3><input id="radio-file" type="file" accept="audio/*"><audio id="radio-audio" controls></audio><p>Local monitoring only. This mix is not yet sent to the public station stream.</p></article>';
  }
  if(mode==='tv'&&canBroadcast()){
   const sid='mega_prime_tv';if(!assigned(sid))return out+'<h1>Access denied</h1>';
   return out+'<h1>Quick TV Studio</h1><h2>'+esc(name(sid))+'</h2><article><div id="camera-preview"></div><button id="tv-camera">Start camera preview</button> <button id="tv-stop">Stop camera</button><p>Camera preview is local to this device. Public video transmission is not connected yet.</p></article><article><h3>Video upload</h3><input id="tv-file" type="file" accept="video/*"><video id="tv-upload-preview" controls playsinline></video></article>';
  }
  if(mode==='reporter'&&(canReport()||canBroadcast()||manager())){
   const rows=sessions.filter(x=>manager()||x.created_by===p().id||assigned(x.station));
   return out+'<h1>Outside Broadcast Desk</h1><p>Request a live reporter connection for a station. Management approves or disconnects requests.</p><form id="report-request"><label>Station<select name="station">'+ids.filter(assigned).map(x=>'<option value="'+x+'">'+esc(name(x))+'</option>').join('')+'</select></label><label>Live from / location<input name="location" maxlength="120" required></label><label>Contribution link (optional)<input name="contribution_url" type="url"></label><button>Request connection</button></form><h2>Connections</h2>'+rows.map(x=>'<article><strong>'+esc(name(x.station))+'</strong><p>'+esc(x.location)+' · '+esc(x.status)+'</p>'+(manager()?'<button class="session-status" data-id="'+x.id+'" data-status="connected">Connect</button> <button class="session-status" data-id="'+x.id+'" data-status="disconnected">Disconnect</button>':'')+'</article>').join('');
  }
  if(mode==='monitor'&&manager()){
   return out+'<h1>Management Live Monitor</h1><p>Operational status overview. It displays control-plane state, not an actual decoded programme preview.</p><div id="management-monitor"><p>Loading station status…</p></div>';
  }
  return out+'<h1>Production workspace</h1><p>Access denied or workspace unavailable.</p>';
 }
 function bind(route){
  const [,mode,id]=route.split('/'),db=getDb();
  const valid=['radio','tv','reporter','monitor'].includes(mode)&&((mode==='radio'||mode==='tv')&&canBroadcast()||(mode==='reporter'&&(canReport()||canBroadcast()||manager()))||(mode==='monitor'&&manager()));
  if(!valid){stop();activeMode='';return;}
  if(activeMode!==mode){stop();activeMode=mode;}
  if(!db)return;
  if(mode==='radio'){
   document.querySelector('#radio-start')?.addEventListener('click',async()=>{try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});stop();mic=stream;audioCtx=new AudioContext();const source=audioCtx.createMediaStreamSource(stream);micGain=audioCtx.createGain();musicGain=audioCtx.createGain();source.connect(micGain).connect(audioCtx.destination);const a=document.querySelector('#radio-audio');if(a?.src){musicEl=a;const ms=audioCtx.createMediaElementSource(a);ms.connect(musicGain).connect(audioCtx.destination);}micGain.gain.value=.8;musicGain.gain.value=.6;document.querySelector('#radio-state').textContent='Local mixer preview active.';}catch{notice='Microphone permission unavailable. Use HTTPS and allow microphone access.';refresh();}});
   document.querySelector('#radio-mic')?.addEventListener('input',e=>{if(micGain)micGain.gain.value=Number(e.target.value)/100;});
   document.querySelector('#radio-music')?.addEventListener('input',e=>{if(musicGain)musicGain.gain.value=Number(e.target.value)/100;});
   document.querySelector('#radio-stop')?.addEventListener('click',()=>{stop();const x=document.querySelector('#radio-state');if(x)x.textContent='Preview stopped.';});
   document.querySelector('#radio-file')?.addEventListener('change',e=>{const f=e.target.files?.[0],a=document.querySelector('#radio-audio');if(f&&a){a.src=URL.createObjectURL(f);a.load();}});
  }
  if(mode==='tv'){
   document.querySelector('#tv-camera')?.addEventListener('click',async()=>{try{camera=await navigator.mediaDevices.getUserMedia({video:true,audio:true});const v=document.createElement('video');v.autoplay=true;v.muted=true;v.playsInline=true;v.srcObject=camera;v.style.maxWidth='100%';document.querySelector('#camera-preview').replaceChildren(v);}catch{notice='Camera/microphone permission unavailable.';refresh();}});
   document.querySelector('#tv-stop')?.addEventListener('click',()=>{if(camera)camera.getTracks().forEach(t=>t.stop());camera=null;document.querySelector('#camera-preview').replaceChildren();});
   document.querySelector('#tv-file')?.addEventListener('change',e=>{const f=e.target.files?.[0],v=document.querySelector('#tv-upload-preview');if(f&&v)v.src=URL.createObjectURL(f);});
  }
  if(mode==='reporter'){
   if(!sessionsLoaded){sessionsLoaded=true;db.from('production_sessions').select('*').order('created_at',{ascending:false}).then(({data,error})=>{sessions=data||[];if(error)notice=error.message;refresh();});}
   const f=document.querySelector('#report-request');if(f)f.onsubmit=async e=>{e.preventDefault();const d=new FormData(f),payload={station:d.get('station'),location:String(d.get('location')).trim(),contribution_url:d.get('contribution_url')||null,created_by:p().id,status:'requested'};const {error}=await db.from('production_sessions').insert(payload);notice=error?error.message:'Reporter connection request submitted.';if(!error){sessions=[];sessionsLoaded=false;}refresh();};
   document.querySelectorAll('.session-status').forEach(b=>b.onclick=async()=>{const {error}=await db.from('production_sessions').update({status:b.dataset.status,updated_at:new Date().toISOString()}).eq('id',b.dataset.id);notice=error?error.message:'Connection status updated.';refresh();});
  }
  if(mode==='monitor'){
   if(!monitorLoaded){monitorLoaded=true;db.from('station_transmissions').select('station,status,started_at,stream_url').eq('status','on_air').then(async a=>{const b=await db.from('production_sessions').select('station,status,location,created_at').in('status',['requested','connected']);monitor=a.data||[];const el=document.querySelector('#management-monitor');if(el)el.innerHTML=ids.map(s=>'<article><h3>'+esc(name(s))+'</h3><p>'+((monitor.find(x=>x.station===s)?.status)||'OFF AIR')+'</p><p>Reporter links: '+(b.data||[]).filter(x=>x.station===s).map(x=>esc(x.location)+' ('+esc(x.status)+')').join(', ')+'</p></article>').join('');});}
  }
 }
 return {view,bind,stop};
}
