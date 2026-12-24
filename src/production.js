import { Room, RoomEvent, Track } from 'livekit-client';

export function createProduction({getDb,getProfile,esc,refresh,getStations}){
 const ids=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 let room=null,activeMode='',mic=null,camera=null,audioCtx=null,micGain=null,micSource=null,musicGain=null,musicSource=null,musicEl=null,musicMuted=false,tvMicGain=null,tvMicSource=null,tvAudioDestination=null,tvMicMuted=false,notice='',sessions=[],sessionsLoaded=false,monitorLoaded=false;
 const previews=new Map();
 const p=()=>getProfile(),roles=()=>p()?.active?[p().role,...(p().additional_roles||[])]:[];
 const manager=()=>roles().some(x=>['director','manager'].includes(x));
 const canBroadcast=()=>manager()||roles().includes('broadcaster'),canReport=()=>roles().includes('reporter');
 const assigned=id=>manager()||(p()?.stations||[]).includes(id);
 const name=id=>getStations().find(s=>s.station===id)?.station_name||id;
 const msg=()=>notice?'<p class="notice" role="status">'+esc(notice)+'</p>':'';
 async function responseError(error,data,fallback='Request failed.'){let detail=data?.error;if(error?.context?.json){try{const body=await error.context.json();detail=body.error||detail;}catch{}}return detail||error?.message||fallback;}
 async function programmeOptions(station,selectId,titleId,presenterId){
  const select=document.querySelector('#'+selectId);if(!select)return;
  const {data,error}=await getDb().from('station_programmes').select('id,title,presenter,starts_at,ends_at').eq('station',station).eq('published',true).order('starts_at',{ascending:true}).limit(40);
  if(error){select.replaceChildren(new Option('Schedule unavailable',''));return;}
  select.replaceChildren(new Option('Choose a published programme',''));
  (data||[]).forEach(item=>{const o=new Option(item.title+' · '+new Date(item.starts_at).toLocaleString(),item.id);o.dataset.title=item.title;o.dataset.presenter=item.presenter||'';select.add(o);});
  select.addEventListener('change',()=>{const o=select.selectedOptions[0],t=titleId?document.querySelector('#'+titleId):null,p=presenterId?document.querySelector('#'+presenterId):null;if(o?.dataset.title){if(t)t.value=o.dataset.title;if(p)p.value=o.dataset.presenter;}});
 }
 async function mediaOptions(station,selectId){
  const select=document.querySelector('#'+selectId);if(!select||select.dataset.loaded==='true')return;select.dataset.loaded='true';
  const {data,error}=await getDb().from('media_library').select('id,title,file_url').eq('station',station).eq('is_published',true).order('title');
  if(error){select.replaceChildren(new Option('Approved media unavailable',''));return;}
  select.replaceChildren(new Option(data?.length?'Choose approved station audio':'No approved station audio yet',''));
  (data||[]).forEach(item=>{const option=new Option(item.title,item.id);option.dataset.fileUrl=item.file_url;select.add(option);});
 }
 async function handover(station,selectId,presenterId,noteId,statusId){
  const selected=document.querySelector('#'+selectId)?.selectedOptions?.[0],profile=p();
  if(!selected?.value){notice='Choose a published programme before recording the handover.';refresh();return;}
  const {error}=await getDb().from('station_programme_handoffs').insert({station,programme_id:selected.value,presenter_name:document.querySelector('#'+presenterId)?.value?.trim()||'',handover_note:document.querySelector('#'+noteId)?.value?.trim()||'',handed_over_by:profile.id});
  if(error){notice=error.message||'Could not record programme handover.';refresh();return;}
  const status=document.querySelector('#'+statusId);if(status)status.textContent='Handover recorded. The station output was left running.';
  notice='Programme handover recorded without stopping the station output.';refresh();
 }
 function stopRoom(){const r=room;room=null;if(r)r.disconnect().catch(()=>{});}
 function stopMedia(){if(mic)mic.getTracks().forEach(t=>t.stop());if(camera)camera.getTracks().forEach(t=>t.stop());mic=camera=null;if(micSource){micSource.disconnect();micSource=null;}if(micGain){micGain.disconnect();micGain=null;}if(musicGain)musicGain.disconnect();if(tvMicSource){tvMicSource.disconnect();tvMicSource=null;}if(tvMicGain){tvMicGain.disconnect();tvMicGain=null;}if(tvAudioDestination){tvAudioDestination.stream.getTracks().forEach(t=>t.stop());tvAudioDestination=null;}if(musicEl)musicEl.pause();if(audioCtx)audioCtx.suspend().catch(()=>{});}
 function stopPreviews(){for(const r of previews.values())r.disconnect().catch(()=>{});previews.clear();document.querySelectorAll('[data-reporter-preview]').forEach(el=>{el.pause?.();el.srcObject=null;el.remove();});}
 function stop(){stopRoom();stopMedia();stopPreviews();}
 async function getLiveToken(action,sessionId){
  const {data,error}=await getDb().functions.invoke('reporter-live-control',{body:{action,session_id:sessionId}});
  if(error||!data?.token||!data?.url)throw new Error(await responseError(error,data,'Reporter live service is not configured.'));
  return data;
 }
 async function openReporter(sessionId){
  const token=await getLiveToken('token',sessionId),r=new Room({adaptiveStream:true,dynacast:true});
  await r.connect(token.url,token.token);room=r;
  camera=await navigator.mediaDevices.getUserMedia({video:true,audio:true});
  for(const t of camera.getTracks())await r.localParticipant.publishTrack(t,{name:t.kind==='video'?'reporter-camera':'reporter-audio',source:t.kind==='video'?Track.Source.Camera:Track.Source.Microphone});
  return r;
 }
 function view(route){
  const [,mode,id]=route.split('/');
  let out='<p><a href="#portal">Staff portal</a></p>'+msg();
  if(mode==='radio'&&canBroadcast()){
   const sid=id||ids.find(x=>x!=='mega_prime_tv'&&assigned(x));if(!sid||sid==='mega_prime_tv'||!assigned(sid))return out+'<h1>Access denied</h1>';
   return out+'<h1>Quick Radio Studio</h1><h2>'+esc(name(sid))+'</h2><article><h3>Programme handover</h3><p>Choose the programme and presenter taking over. This records the changeover without stopping station output.</p><label>Programme<select id="radio-programme"><option value="">Loading published programmes…</option></select></label><label>Incoming presenter<input id="radio-handover-presenter" maxlength="80"></label><label>Handover note<input id="radio-handover-note" maxlength="240" placeholder="Optional"></label><button id="radio-handover">Record handover (keep output live)</button><p id="radio-handover-status" role="status"></p></article><article><p>Microphone and music have independent manual levels; there is no automatic ducking.</p><label>Microphone level <output id="radio-mic-level">80%</output><input id="radio-mic" type="range" min="0" max="100" value="80"></label><button id="radio-mute" type="button">Mute microphone</button><span id="radio-mic-indicator" class="mic-indicator mic-off">MIC OFF</span><label>Music level <output id="radio-music-level">60%</output><input id="radio-music" type="range" min="0" max="100" value="60"></label><button id="radio-start">Connect microphone and start radio</button> <button id="radio-stop">Stop programme mix</button><p id="radio-state">Not connected.</p></article><article><h3>Public radio output</h3><p id="radio-output-status" role="status">Checking public output…</p><button id="radio-public-start">Start public radio output</button> <button id="radio-public-stop">Stop public radio output</button><p>Start the public stream after the programme mix is connected. This makes the station production room available to listeners on The Prime Society website.</p></article><article><h3>Music source</h3><label>Approved station library<select id="radio-library-media"><option value="">Loading approved media…</option></select></label><p>Or choose an audio file from this device:</p><input id="radio-file" type="file" accept="audio/*"><div id="radio-audio-host"></div><p>Music keeps playing in the live mix when you visit another page.</p></article>';
  }
  if(mode==='tv'&&(canBroadcast()||manager())){
   if(!assigned('mega_prime_tv'))return out+'<h1>Access denied</h1>';
   return out+'<h1>Quick TV Studio</h1><h2>'+esc(name('mega_prime_tv'))+'</h2><article class="tv-studio-camera"><h3>TV camera connection</h3><div id="camera-preview" class="camera-preview"><p>Camera preview will appear here after you connect.</p></div><p id="tv-camera-status" role="status">Camera is OFF.</p><label>TV microphone level <output id="tv-mic-level-value">80%</output><input id="tv-mic-level" type="range" min="0" max="100" value="80"></label><button id="tv-mic-mute" type="button">Mute TV microphone</button> <span id="tv-mic-indicator" class="mic-indicator mic-off">MIC OFF</span><div class="studio-actions"><button id="tv-camera">Connect camera & microphone</button> <button id="tv-stop" class="secondary-action">Stop camera</button></div><p>You may visit other website pages while the TV broadcast continues. Return here to manage the camera.</p></article><article><h3>Programme-aware TV graphics</h3><label>Published programme<select id="tv-programme"><option value="">Loading published programmes…</option></select></label><p>Selecting a programme fills the title and presenter fields below. Graphics are included when public TV output starts.</p></article><article><h3>Programme handover</h3><label>Incoming presenter<input id="tv-handover-presenter" maxlength="80"></label><label>Handover note<input id="tv-handover-note" maxlength="240" placeholder="Optional"></label><button id="tv-handover">Record handover (keep output live)</button><p id="tv-handover-status" role="status"></p></article><article class="tv-onair-panel"><h3>TV ON AIR controls</h3><p id="tv-output-status" role="status">Checking public output…</p><p>First connect the camera above. Then press <strong>Start public TV output</strong> to put Mega Prime TV ON AIR. Press <strong>Stop public TV output</strong> to take it OFF AIR.</p><label>Camera arrangement<select id="tv-live-layout"><option value="studio-grid">Studio grid</option><option value="reporter-side-by-side">Reporter side-by-side</option><option value="reporter-full">Reporter full screen</option></select></label><label>Live location / lower-third<input id="tv-live-lower" maxlength="120" placeholder="e.g. Kakamega County"></label><label>Programme title<input id="tv-live-title" maxlength="100" placeholder="e.g. Prime Time News"></label><label>Presenter / anchor<input id="tv-live-presenter" maxlength="80" placeholder="Presenter name"></label><label>News ticker<input id="tv-live-ticker" maxlength="240" placeholder="Headlines or programme updates"></label><button id="tv-public-start">Start public TV output</button> <button id="tv-public-stop">Stop public TV output</button><p>Starting public output sends the TV studio room to the station&#39;s configured public stream. Changes to graphics apply when output starts.</p></article><article><h3>Video upload preview</h3><input id="tv-file" type="file" accept="video/*"><video id="tv-upload-preview" controls playsinline style="max-width:100%"></video><p>Uploaded videos remain local previews and are not automatically inserted into the live programme.</p></article>';
  }
  if(mode==='reporter'&&(canReport()||canBroadcast()||manager())){
   const rows=sessions.filter(x=>manager()||x.created_by===p().id||(canBroadcast()&&assigned(x.station)));
   return out+'<h1>Outside Broadcast Desk</h1><p>Reporters submit a location, then management authorizes the live connection. An approved reporter can publish phone camera and microphone into the station programme.</p>'+(canReport()&&!manager()?'<form id="report-request"><label>Station<select name="station">'+ids.filter(assigned).map(x=>'<option value="'+x+'">'+esc(name(x))+'</option>').join('')+'</select></label><label>Live from / location<input name="location" maxlength="120" required></label><label>Contribution link (optional)<input name="contribution_url" type="url"></label><button>Request connection</button></form>':'')+'<button id="refresh-reporters">Refresh connections</button><h2>Connections</h2>'+rows.map(x=>'<article><strong>'+esc(name(x.station))+'</strong><p>Live from '+esc(x.location)+' · '+esc(x.status)+'</p>'+(manager()?'<button class="session-status" data-id="'+x.id+'" data-status="connected">Approve / connect</button> <button class="reporter-disconnect" data-id="'+x.id+'">Disconnect live feed</button>':'')+(canReport()&&x.created_by===p().id&&x.status==='connected'?'<button class="reporter-go-live" data-id="'+x.id+'">Go live from this location</button>':'')+'</article>').join('')+'<div id="reporter-local-preview"></div>';
  }
  if(mode==='monitor'&&manager()){
   const rows=sessions.filter(x=>x.status==='connected');
   return out+'<h1>Management Live Monitor</h1><p>Preview approved outside-broadcast feeds and remove them from the programme when needed.</p><div class="cards">'+ids.map(s=>'<article><h3>'+esc(name(s))+'</h3><p>'+(s==='mega_prime_tv'?'Television':'Radio')+' production output</p><p>'+((sessions.find(x=>x.station===s&&x.status==='connected')?.location)||'No connected reporter')+'</p></article>').join('')+'</div><h2>Connected reporter feeds</h2>'+rows.map(x=>'<article><h3>'+esc(name(x.station))+'</h3><p><strong>Live from '+esc(x.location)+'</strong></p><button class="preview-reporter" data-id="'+x.id+'">Preview live reporter</button> <button class="reporter-disconnect" data-id="'+x.id+'">Disconnect reporter</button><div id="preview-'+x.id+'" class="reporter-preview"></div></article>').join('')+'<div id="management-monitor"></div>';
  }
  return out+'<h1>Production workspace</h1><p>Access denied or workspace unavailable.</p>';
 }
 function bind(route){
  const [,mode,id]=route.split('/'),db=getDb();
  const valid=['radio','tv','reporter','monitor'].includes(mode)&&((mode==='radio'&&canBroadcast())||(mode==='tv'&&(canBroadcast()||manager()))||(mode==='reporter'&&(canReport()||canBroadcast()||manager()))||(mode==='monitor'&&manager()));
  // The publisher belongs to the signed-in session, not to this page.
  // Route changes must never disconnect a live station broadcast.
  if(!valid){activeMode='';return;}
  activeMode=mode;
  if(!db)return;
  if(mode==='radio'){
   const radioStation=id||ids.find(x=>x!=='mega_prime_tv'&&assigned(x));
    programmeOptions(radioStation,'radio-programme',null,null);
   mediaOptions(radioStation,'radio-library-media');
   document.querySelector('#radio-handover')?.addEventListener('click',()=>handover(radioStation,'radio-programme','radio-handover-presenter','radio-handover-note','radio-handover-status'));
   const outputStatus=document.querySelector('#radio-output-status');
   const outputButtons=[document.querySelector('#radio-public-start'),document.querySelector('#radio-public-stop')].filter(Boolean);
   const setRadioOutput=async(action)=>{
    outputButtons.forEach(b=>b.disabled=true);
    if(outputStatus)outputStatus.textContent=action==='start'?'Starting public radio output…':'Stopping public radio output…';
    try{
     const {data,error}=await db.functions.invoke('station-output-control',{body:{action,station:id||ids.find(x=>x!=='mega_prime_tv'&&assigned(x))}});
     if(error||data?.error)throw new Error(await responseError(error,data,'Public radio output request failed.'));
     if(outputStatus)outputStatus.textContent=action==='start'?'ON AIR · Public radio output is running.':'OFF AIR · Public radio output has stopped.';
    }catch(err){if(outputStatus)outputStatus.textContent=err.message||'Public radio output request failed.';}
    finally{outputButtons.forEach(b=>b.disabled=false);}
   };
   if(outputStatus)db.functions.invoke('station-output-control',{body:{action:'status',station:id||ids.find(x=>x!=='mega_prime_tv'&&assigned(x))}}).then(({data,error})=>{
    if(!outputStatus)return;
    if(error||data?.error)outputStatus.textContent=data?.error||error?.message||'Output status unavailable.';
    else outputStatus.textContent=data.status==='active'?'ON AIR · Public radio output is running.':'OFF AIR · Public radio output is stopped.';
   });
   document.querySelector('#radio-public-start')?.addEventListener('click',()=>setRadioOutput('start'));
   document.querySelector('#radio-public-stop')?.addEventListener('click',()=>setRadioOutput('stop'));
   const radioState=document.querySelector('#radio-state');if(radioState&&room)radioState.textContent='CONNECTED · Your radio programme is still publishing, even if you visit another page.';if(musicEl){const host=document.querySelector('#radio-audio-host');if(host&&!host.contains(musicEl))host.append(musicEl);}
   const start=document.querySelector('#radio-start');if(start)start.onclick=async()=>{
    start.disabled=true;notice='';
    try{
     stopRoom();stopMedia();const sid=id||ids.find(x=>x!=='mega_prime_tv'&&assigned(x));
     const {data,error}=await db.functions.invoke('station-live-token',{body:{station:sid,mode:'broadcaster'}});if(error||!data?.token)throw new Error(await responseError(error,data,'Broadcaster room service unavailable.'));
     const r=new Room({adaptiveStream:true,dynacast:true});await r.connect(data.url,data.token);room=r;
      mic=await navigator.mediaDevices.getUserMedia({audio:true});if(!audioCtx)audioCtx=new AudioContext();await audioCtx.resume();
      const dest=audioCtx.createMediaStreamDestination();micSource=audioCtx.createMediaStreamSource(mic);micGain=audioCtx.createGain();micGain.gain.value=musicMuted?0:Number(document.querySelector('#radio-mic')?.value||80)/100;micSource.connect(micGain);micGain.connect(dest);
      if(!musicEl){musicEl=new Audio();musicEl.controls=true;musicEl.preload='auto';musicEl.style.width='100%';}const host=document.querySelector('#radio-audio-host');if(host&&!host.contains(musicEl))host.append(musicEl);if(!musicSource){musicSource=audioCtx.createMediaElementSource(musicEl);musicGain=audioCtx.createGain();musicSource.connect(musicGain);}musicGain.gain.value=Number(document.querySelector('#radio-music')?.value||60)/100;musicGain.connect(audioCtx.destination);musicGain.connect(dest);if(musicEl.src)await musicEl.play().catch(()=>{});
     await room.localParticipant.publishTrack(dest.stream.getAudioTracks()[0],{name:'programme-mix',source:Track.Source.Microphone});document.querySelector('#radio-state').textContent='LIVE CONNECTION · You can move around the website without stopping this broadcast.';const indicator=document.querySelector('#radio-mic-indicator');if(indicator){indicator.textContent=musicMuted?'MIC MUTED':'MIC ON';indicator.className='mic-indicator '+(musicMuted?'mic-off':'mic-on');}
    }catch(e){stop();notice=e.message||'Could not publish radio mix.';refresh();}finally{const b=document.querySelector('#radio-start');if(b)b.disabled=false;}
   };
   document.querySelector('#radio-mic')?.addEventListener('input',e=>{const n=document.querySelector('#radio-mic-level');if(n)n.textContent=e.target.value+'%';if(micGain)micGain.gain.value=musicMuted?0:Number(e.target.value)/100;});
   document.querySelector('#radio-mute')?.addEventListener('click',e=>{musicMuted=!musicMuted;if(micGain)micGain.gain.value=musicMuted?0:Number(document.querySelector('#radio-mic')?.value||80)/100;e.currentTarget.textContent=musicMuted?'Unmute microphone':'Mute microphone';const i=document.querySelector('#radio-mic-indicator');if(i){i.textContent=musicMuted?'MIC MUTED':'MIC ON';i.className='mic-indicator '+(musicMuted?'mic-off':'mic-on');}});
   document.querySelector('#radio-music')?.addEventListener('input',e=>{const n=document.querySelector('#radio-music-level');if(n)n.textContent=e.target.value+'%';if(musicGain)musicGain.gain.value=Number(e.target.value)/100;});
   const stopButton=document.querySelector('#radio-stop');if(stopButton)stopButton.onclick=()=>{stop();const el=document.querySelector('#radio-state');if(el)el.textContent='OFF AIR · Programme mix stopped.';const indicator=document.querySelector('#radio-mic-indicator');if(indicator){indicator.textContent='MIC OFF';indicator.className='mic-indicator mic-off';}};
    document.querySelector('#radio-file')?.addEventListener('change',e=>{const f=e.target.files?.[0];if(f){if(!musicEl){musicEl=new Audio();musicEl.controls=true;musicEl.preload='auto';musicEl.style.width='100%';}const host=document.querySelector('#radio-audio-host');if(host&&!host.contains(musicEl))host.append(musicEl);musicEl.src=URL.createObjectURL(f);musicEl.load();if(musicGain)musicEl.play().catch(()=>{});}});
    document.querySelector('#radio-library-media')?.addEventListener('change',async e=>{const option=e.target.selectedOptions[0];if(!option?.value)return;try{const {data,error}=await db.storage.from('station-media').createSignedUrl(option.dataset.fileUrl,3600);if(error)throw error;if(!musicEl){musicEl=new Audio();musicEl.controls=true;musicEl.preload='auto';musicEl.style.width='100%';}const host=document.querySelector('#radio-audio-host');if(host&&!host.contains(musicEl))host.append(musicEl);musicEl.src=data.signedUrl;musicEl.load();if(musicGain)await musicEl.play().catch(()=>{});}catch(err){notice=err.message||'Could not load approved station audio.';refresh();}});
  }
  if(mode==='tv'){
   // Reattach the existing camera stream when returning to the TV console.
   const previewHolder=document.querySelector('#camera-preview');
   if(previewHolder&&camera&&camera.getVideoTracks().some(t=>t.readyState==='live')){
    const v=document.createElement('video');v.autoplay=true;v.muted=true;v.playsInline=true;v.srcObject=camera;v.style.width='100%';v.style.maxHeight='420px';v.style.objectFit='contain';previewHolder.replaceChildren(v);
    const cameraStatus=document.querySelector('#tv-camera-status');if(cameraStatus)cameraStatus.textContent='CAMERA CONNECTED · Your TV camera is still publishing.';
   }
   const tvMicLevel=document.querySelector('#tv-mic-level');
   if(tvMicLevel)tvMicLevel.addEventListener('input',e=>{const v=document.querySelector('#tv-mic-level-value');if(v)v.textContent=e.target.value+'%';if(tvMicGain)tvMicGain.gain.value=tvMicMuted?0:Number(e.target.value)/100;});
   document.querySelector('#tv-mic-mute')?.addEventListener('click',e=>{tvMicMuted=!tvMicMuted;if(tvMicGain)tvMicGain.gain.value=tvMicMuted?0:Number(document.querySelector('#tv-mic-level')?.value||80)/100;e.currentTarget.textContent=tvMicMuted?'Unmute TV microphone':'Mute TV microphone';const i=document.querySelector('#tv-mic-indicator');if(i){i.textContent=tvMicMuted?'MIC MUTED':'MIC ON';i.className='mic-indicator '+(tvMicMuted?'mic-off':'mic-on');}});
   if(camera&&camera.getAudioTracks().some(t=>t.readyState==='live')){const i=document.querySelector('#tv-mic-indicator');if(i){i.textContent=tvMicMuted?'MIC MUTED':'MIC ON';i.className='mic-indicator '+(tvMicMuted?'mic-off':'mic-on');}}
   programmeOptions('mega_prime_tv','tv-programme','tv-live-title','tv-live-presenter');
   document.querySelector('#tv-handover')?.addEventListener('click',()=>handover('mega_prime_tv','tv-programme','tv-handover-presenter','tv-handover-note','tv-handover-status'));
   const statusEl=document.querySelector('#tv-output-status');
   const outputButtons=[document.querySelector('#tv-public-start'),document.querySelector('#tv-public-stop')].filter(Boolean);
   const outputRequest=async(action)=>{
    outputButtons.forEach(b=>b.disabled=true);
    if(statusEl)statusEl.textContent=action==='start'?'Starting public TV output…':'Stopping public TV output…';
    try{
     const {data,error}=await db.functions.invoke('station-output-control',{body:{action,station:'mega_prime_tv',layout:document.querySelector('#tv-live-layout')?.value||'studio-grid',lower_third:document.querySelector('#tv-live-lower')?.value||'',programme_title:document.querySelector('#tv-live-title')?.value||'',presenter_name:document.querySelector('#tv-live-presenter')?.value||'',ticker:document.querySelector('#tv-live-ticker')?.value||''}});
     if(error||data?.error)throw new Error(await responseError(error,data,'Public TV output request failed.'));
     if(statusEl)statusEl.textContent=action==='start'?'ON AIR · Public TV output is running.':'OFF AIR · Public TV output has stopped.';
    }catch(err){if(statusEl)statusEl.textContent=err.message||'Public TV output request failed.';}
    finally{outputButtons.forEach(b=>b.disabled=false);}
   };
   if(statusEl)db.functions.invoke('station-output-control',{body:{action:'status',station:'mega_prime_tv'}}).then(({data,error})=>{
    if(!statusEl)return;
    if(error||data?.error)statusEl.textContent=data?.error||error?.message||'Output status unavailable.';
    else statusEl.textContent=data.status==='active'?'ON AIR · Public TV output is running.':'OFF AIR · Public TV output is stopped.';
   });
   document.querySelector('#tv-public-start')?.addEventListener('click',()=>outputRequest('start'));
   document.querySelector('#tv-public-stop')?.addEventListener('click',()=>outputRequest('stop'));
   const start=document.querySelector('#tv-camera');if(start)start.onclick=async()=>{
    start.disabled=true;try{stopRoom();stopMedia();const {data,error}=await db.functions.invoke('station-live-token',{body:{station:'mega_prime_tv',mode:'broadcaster'}});if(error||!data?.token)throw new Error(await responseError(error,data,'TV room service unavailable.'));const r=new Room({adaptiveStream:true,dynacast:true});await r.connect(data.url,data.token);room=r;camera=await navigator.mediaDevices.getUserMedia({video:true,audio:true});const v=document.createElement('video');v.autoplay=true;v.muted=true;v.playsInline=true;v.srcObject=camera;v.style.maxWidth='100%';document.querySelector('#camera-preview').replaceChildren(v);const videoTrack=camera.getVideoTracks()[0];if(!videoTrack)throw new Error('No camera video track was found. Check camera permission and try again.');await r.localParticipant.publishTrack(videoTrack,{name:'programme-camera',source:Track.Source.Camera});const audioTracks=camera.getAudioTracks();if(audioTracks.length){if(!audioCtx)audioCtx=new AudioContext();await audioCtx.resume();tvMicSource=audioCtx.createMediaStreamSource(new MediaStream(audioTracks));tvMicGain=audioCtx.createGain();tvMicGain.gain.value=tvMicMuted?0:Number(document.querySelector('#tv-mic-level')?.value||80)/100;tvAudioDestination=audioCtx.createMediaStreamDestination();tvMicSource.connect(tvMicGain);tvMicGain.connect(tvAudioDestination);await r.localParticipant.publishTrack(tvAudioDestination.stream.getAudioTracks()[0],{name:'programme-audio',source:Track.Source.Microphone});}const status=document.querySelector('#tv-camera-status');if(status)status.textContent='CAMERA CONNECTED · Your camera and microphone are publishing to Mega Prime TV.';const micIndicator=document.querySelector('#tv-mic-indicator');if(micIndicator){micIndicator.textContent=audioTracks.length?(tvMicMuted?'MIC MUTED':'MIC ON'):'MIC UNAVAILABLE';micIndicator.className='mic-indicator '+(audioTracks.length&&!tvMicMuted?'mic-on':'mic-off');}const preview=document.querySelector('#camera-preview');if(preview)preview.classList.add('camera-connected');}catch(e){stop();const status=document.querySelector('#tv-camera-status');if(status)status.textContent='CAMERA OFF · '+(e.message||'Camera/microphone unavailable.');const preview=document.querySelector('#camera-preview');if(preview)preview.replaceChildren(Object.assign(document.createElement('p'),{textContent:'Camera is not connected. Check browser camera permission and try again.'}));}finally{const b=document.querySelector('#tv-camera');if(b)b.disabled=false;}
   };
   const stopButton=document.querySelector('#tv-stop');if(stopButton)stopButton.onclick=()=>{stop();const status=document.querySelector('#tv-camera-status');if(status)status.textContent='CAMERA OFF · Camera and microphone have stopped.';const micIndicator=document.querySelector('#tv-mic-indicator');if(micIndicator){micIndicator.textContent='MIC OFF';micIndicator.className='mic-indicator mic-off';}const preview=document.querySelector('#camera-preview');if(preview){preview.classList.remove('camera-connected');preview.replaceChildren(Object.assign(document.createElement('p'),{textContent:'Camera preview will appear here after you connect.'}));}};
   document.querySelector('#tv-file')?.addEventListener('change',e=>{const f=e.target.files?.[0],v=document.querySelector('#tv-upload-preview');if(f&&v)v.src=URL.createObjectURL(f);});
  }
  if(mode==='reporter'){
   if(!sessionsLoaded){sessionsLoaded=true;db.from('production_sessions').select('*').order('created_at',{ascending:false}).then(({data,error})=>{sessions=data||[];if(error)notice=error.message;refresh();});}
   document.querySelector('#refresh-reporters')?.addEventListener('click',async()=>{const {data,error}=await db.from('production_sessions').select('*').order('created_at',{ascending:false});if(!error)sessions=data||[];else notice=error.message;refresh();});
   const f=document.querySelector('#report-request');if(f)f.onsubmit=async e=>{e.preventDefault();const d=new FormData(f),{error}=await db.from('production_sessions').insert({station:d.get('station'),location:String(d.get('location')).trim(),contribution_url:d.get('contribution_url')||null,created_by:p().id,status:'requested'});notice=error?error.message:'Reporter connection request submitted.';if(!error)sessionsLoaded=false;refresh();};
   document.querySelectorAll('.session-status').forEach(b=>b.onclick=async()=>{const {error}=await db.from('production_sessions').update({status:'connected',updated_at:new Date().toISOString()}).eq('id',b.dataset.id);notice=error?error.message:'Reporter approved. They can now go live.';sessionsLoaded=false;refresh();});
   document.querySelectorAll('.reporter-go-live').forEach(b=>b.onclick=async()=>{
    b.disabled=true;try{stopRoom();stopMedia();await openReporter(b.dataset.id);notice='Your live camera and microphone are now connected to the station production room.';const preview=document.querySelector('#reporter-local-preview');if(preview){const v=document.createElement('video');v.autoplay=true;v.muted=true;v.playsInline=true;v.srcObject=camera;v.style.maxWidth='100%';preview.replaceChildren(v);}refresh();}catch(e){stop();notice=e.message||'Could not connect reporter feed.';refresh();}
   });
   document.querySelectorAll('.reporter-disconnect').forEach(b=>b.onclick=async()=>{b.disabled=true;const {data,error}=await db.functions.invoke('reporter-live-control',{body:{action:'disconnect',session_id:b.dataset.id}});notice=error||data?.error?(data?.error||error.message):'Reporter feed disconnected.';sessionsLoaded=false;refresh();});
  }
  if(mode==='monitor'){
   if(!sessionsLoaded){sessionsLoaded=true;db.from('production_sessions').select('*').order('created_at',{ascending:false}).then(({data,error})=>{sessions=data||[];if(error)notice=error.message;refresh();});}
   document.querySelectorAll('.preview-reporter').forEach(b=>b.onclick=async()=>{
    b.disabled=true;try{const token=await getLiveToken('preview',b.dataset.id),r=new Room({adaptiveStream:true,dynacast:true});const holder=document.querySelector('#preview-'+b.dataset.id);r.on(RoomEvent.TrackSubscribed,(track)=>{const el=track.attach();el.dataset.reporterPreview='true';el.autoplay=true;el.playsInline=true;el.style.width='100%';holder?.append(el);});r.on(RoomEvent.TrackUnsubscribed,track=>track.detach().forEach(el=>{el.srcObject=null;el.remove();}));await r.connect(token.url,token.token);previews.set(b.dataset.id,r);}catch(e){notice=e.message||'Preview unavailable.';refresh();}finally{b.disabled=false;}
   });
   document.querySelectorAll('.reporter-disconnect').forEach(b=>b.onclick=async()=>{b.disabled=true;const {data,error}=await db.functions.invoke('reporter-live-control',{body:{action:'disconnect',session_id:b.dataset.id}});notice=error||data?.error?(data?.error||error.message):'Reporter disconnected from programme.';sessionsLoaded=false;stopPreviews();refresh();});
  }
 }
 return {view,bind,stop};
}
