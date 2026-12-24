import { uploadStationFile } from './media-upload.js';
import { Room, RoomEvent, Track } from 'livekit-client';

export function createProduction({getDb,getProfile,esc,refresh,getStations}){
 const ids=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 let radioMixDestination=null,radioStationConnected="",room=null,activeMode='',mic=null,camera=null,audioCtx=null,micGain=null,micSource=null,musicGain=null,musicSource=null,musicEl=null,tvMusicEl=null,tvMusicSource=null,tvMusicGain=null,micMuted=false,tvMicGain=null,tvMicSource=null,tvAudioDestination=null,tvMicMuted=false,notice='',sessions=[],sessionsLoaded=false,monitorLoaded=false,radioOnAir=false,tvOnAir=false,playlistRows=[],playlistMedia=[],currentPlaylistId='';
 const previews=new Map(); let cameraFacing='user';
 const p=()=>getProfile(),roles=()=>p()?.active?[p().role,...(p().additional_roles||[])]:[];
 const manager=()=>roles().some(x=>['director','manager'].includes(x));
 const canBroadcast=()=>manager()||roles().includes('broadcaster')||roles().includes('news_anchor'),canReport=()=>roles().includes('reporter');
 const assigned=id=>manager()||(p()?.stations||[]).includes(id);
 const name=id=>getStations().find(s=>s.station===id)?.station_name||id;
 const msg=()=>notice?'<p class="notice" role="status">'+esc(notice)+'</p>':'';
 const pref=(key,fallback)=>{try{return localStorage.getItem('prime-studio-'+key)??String(fallback)}catch{return String(fallback)}};
 const savePref=(key,value)=>{try{localStorage.setItem('prime-studio-'+key,String(value))}catch{}};
 const audioElement=()=>{if(!musicEl){musicEl=new Audio();musicEl.controls=false;musicEl.preload='auto';musicEl.style.width='100%';musicEl.id='prime-persistent-music';document.body.append(musicEl);}else if(!musicEl.isConnected)document.body.append(musicEl);return musicEl;};
 const tvAudioElement=()=>{if(!tvMusicEl){tvMusicEl=new Audio();tvMusicEl.controls=false;tvMusicEl.preload='auto';tvMusicEl.id='prime-persistent-tv-music';document.body.append(tvMusicEl);}else if(!tvMusicEl.isConnected)document.body.append(tvMusicEl);return tvMusicEl;};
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
 function stopMedia(keepMusic=false){if(mic)mic.getTracks().forEach(t=>t.stop());if(camera)camera.getTracks().forEach(t=>t.stop());mic=camera=null;if(micSource){micSource.disconnect();micSource=null;}if(micGain){micGain.disconnect();micGain=null;}if(musicGain)musicGain.disconnect();if(radioMixDestination){radioMixDestination.stream.getTracks().forEach(t=>t.stop());radioMixDestination=null;}radioStationConnected='';if(tvMicSource){tvMicSource.disconnect();tvMicSource=null;}if(tvMicGain){tvMicGain.disconnect();tvMicGain=null;}if(tvAudioDestination){tvAudioDestination.stream.getTracks().forEach(t=>t.stop());tvAudioDestination=null;}if(musicEl&&!keepMusic)musicEl.pause();if(tvMusicEl&&!keepMusic)tvMusicEl.pause();if(tvMusicSource){tvMusicSource.disconnect();tvMusicSource=null;}if(tvMusicGain){tvMusicGain.disconnect();tvMusicGain=null;}if(audioCtx)audioCtx.suspend().catch(()=>{});}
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
   return out+'<section class="studio-monitor"><div class="studio-monitor-head"><div><div class="eyebrow">LIVE STUDIO MONITOR</div><h1>'+esc(name(sid))+'</h1><p>Everything for this radio broadcast is on this screen.</p></div><button id="radio-onair" class="onair-toggle off" type="button"><span class="onair-dot"></span><span id="radio-onair-label">OFF AIR</span></button></div><div class="studio-tools"><article><div class="tool-icon">🎙️</div><h3>MIC · Microphone</h3><p id="radio-state">Not connected.</p><label>Mic volume <output id="radio-mic-level">'+esc(pref(sid+'-mic',80))+'%</output><input id="radio-mic" type="range" min="0" max="100" value="'+esc(pref(sid+'-mic',80))+'"></label><button id="radio-mute" type="button">Mute mic</button> <span id="radio-mic-indicator" class="mic-indicator mic-off">MIC OFF</span><button id="radio-start" class="tool-main">Connect microphone</button><button id="radio-music-only" type="button">Connect music-only mix</button><button id="radio-stop" class="secondary-action">Disconnect mic</button></article><article><div class="tool-icon">🎵</div><h3>MUSIC · Playlist</h3><form id="radio-playlist-create" class="compact-form"><label>New playlist name<input name="name" required maxlength="100" placeholder="e.g. Morning Drive"></label><button>Create playlist</button></form><label>Choose playlist<select id="radio-playlist-select"><option value="">Select a playlist</option></select></label><label>Approved station audio<select id="radio-approved-audio"><option value="">Loading approved audio…</option></select></label><button id="radio-add-approved" type="button">Add selected audio to playlist</button><label>Play a song from this phone (Files, Downloads or Drive)<input id="radio-file" type="file" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.flac,.opus"></label><p>Choose a file from your phone. It plays into the live radio mix; use your phone's volume buttons to monitor it.</p><div class="playlist-actions"><button id="radio-local-play" type="button">▶ Play phone file</button><button id="radio-local-pause" type="button">Ⅱ Pause phone file</button></div><label>Upload songs directly into the selected playlist<input id="radio-playlist-files" type="file" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.flac" multiple></label><p id="radio-playlist-message" role="status">Create or choose a playlist, then select audio files to add them.</p><hr><h4>Send music to the station library</h4><p>Use this when a song should be stored permanently for management approval rather than added to your personal playlist.</p><label>Choose library music files<input id="radio-library-files" type="file" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.flac,.opus" multiple></label><p id="radio-library-upload-message" role="status">Your recent station-library uploads will appear here.</p><ul id="radio-library-upload-list"></ul><p><a class="action" href="#library/'+sid+'">Manage the full station media library</a></p><div class="playlist-actions"><button id="radio-playlist-play" type="button">▶ Play playlist</button><button id="radio-playlist-pause" type="button">Ⅱ Pause</button><button id="radio-playlist-next" type="button">Next ▶</button></div><p id="radio-now-playing">Nothing playing</p><p id="radio-playlist-tracklist">Choose a playlist to see its songs.</p><label>Music volume <output id="radio-music-level">'+esc(pref(sid+'-music',60))+'%</output><input id="radio-music" type="range" min="0" max="100" value="'+esc(pref(sid+'-music',60))+'"></label><div id="radio-audio-host"></div></article><article><div class="tool-icon">📡</div><h3>ON AIR · Public broadcast</h3><p id="radio-output-status" role="status">Checking station status…</p><p>Tap ON AIR whenever you are ready. You can broadcast music with the microphone muted or disconnected.</p><label>Programme<select id="radio-programme"><option value="">Loading programmes…</option></select></label><label>Presenter<input id="radio-handover-presenter" maxlength="80" placeholder="Presenter name"></label><button id="radio-handover" type="button">Save handover</button><p id="radio-handover-status" role="status"></p></article></div></section>';
  }
  if(mode==='tv'&&(canBroadcast()||manager())){
   if(!assigned('mega_prime_tv'))return out+'<h1>Access denied</h1>';
   return out+'<section class="studio-monitor"><div class="studio-monitor-head"><div><div class="eyebrow">LIVE TELEVISION MONITOR</div><h1>'+esc(name('mega_prime_tv'))+'</h1><p>Camera, microphone and broadcast controls together.</p></div><button id="tv-onair" class="onair-toggle off" type="button"><span class="onair-dot"></span><span id="tv-onair-label">OFF AIR</span></button></div><div class="tv-monitor-preview"><div id="camera-preview" class="camera-preview"><p>Camera preview appears here.</p></div><p id="tv-camera-status" role="status">CAMERA OFF</p></div><div class="studio-tools"><article><div class="tool-icon">📷</div><h3>CAMERA · Picture</h3><button id="tv-camera" class="tool-main">Connect camera</button><button id="tv-flip" class="secondary-action" type="button">Switch front / back camera</button><button id="tv-stop" class="secondary-action">Disconnect camera</button><p>Camera and microphone permissions are requested when you connect. For music from Google Files or another app, play it aloud on this phone; the TV microphone will capture it as background sound.</p></article><article><div class="tool-icon">🎙️</div><h3>MIC · Sound</h3><p>Phone-speaker audio mode: turn off noise suppression so music is not filtered out. Use your phone volume buttons to adjust the music.</p><label>Play background music from this phone (Files, Downloads or Drive)<input id="tv-music-file" type="file" accept="audio/*,.mp3,.m4a,.aac,.wav,.ogg,.flac,.opus"></label><div class="playlist-actions"><button id="tv-music-play" type="button">▶ Play background music</button><button id="tv-music-pause" type="button">Ⅱ Pause music</button></div><label>Background music volume <output id="tv-music-level-value">70%</output><input id="tv-music-level" type="range" min="0" max="100" value="70"></label><p>Phone volume buttons control what you hear. This music is mixed into the TV broadcast without replacing the camera picture.</p><label>Mic volume <output id="tv-mic-level-value">'+esc(pref('mega_prime_tv-mic',80))+'%</output><input id="tv-mic-level" type="range" min="0" max="100" value="'+esc(pref('mega_prime_tv-mic',80))+'"></label><button id="tv-mic-mute" type="button">Mute mic</button> <span id="tv-mic-indicator" class="mic-indicator mic-off">MIC OFF</span></article><article><div class="tool-icon">📡</div><h3>ON AIR · Broadcast</h3><p id="tv-output-status" role="status">Checking station status…</p><label>Programme<select id="tv-programme"><option value="">Loading programmes…</option></select></label><label>Programme title<input id="tv-live-title" maxlength="100" placeholder="Prime Time News"></label><label>Presenter / anchor<input id="tv-live-presenter" maxlength="80" placeholder="Presenter name"></label><label>Live from<input id="tv-live-lower" maxlength="120" placeholder="Location"></label><label>Ticker label (optional)<input id="tv-live-ticker-label" maxlength="32" placeholder="e.g. BREAKING · SPORTS · WEATHER · LIVE"></label><label>Text to display in the ticker<input id="tv-live-ticker" maxlength="240" placeholder="Leave blank to hide the ticker"></label><button id="tv-update-graphics" type="button">Update headlines & graphics while ON AIR</button><p id="tv-graphics-status" role="status">Set the title, presenter, live location and headlines. Update them without stopping the TV broadcast.</p><label>Screen layout<select id="tv-live-layout"><option value="studio-grid">Studio grid</option><option value="reporter-side-by-side">Reporter side-by-side</option><option value="reporter-full">Reporter full screen</option></select></label><label>Incoming presenter<input id="tv-handover-presenter" maxlength="80" placeholder="Next presenter"></label><label>Handover note<input id="tv-handover-note" maxlength="240" placeholder="Optional"></label><button id="tv-handover" type="button">Save handover</button><p id="tv-handover-status" role="status"></p></article><article><div class="tool-icon">🎞️</div><h3>VIDEO · Playlist</h3><form id="tv-playlist-create" class="compact-form"><label>New playlist name<input name="name" required maxlength="100" placeholder="e.g. News opening"></label><button>Create playlist</button></form><label>Choose playlist<select id="tv-playlist-select"><option value="">Select a playlist</option></select></label><label>Approved station video<select id="tv-approved-video"><option value="">Loading…</option></select></label><button id="tv-add-video" type="button">Add video to playlist</button><label>Upload videos<input id="tv-playlist-files" type="file" accept="video/*" multiple></label><p id="tv-playlist-message" role="status">Create or choose a playlist first.</p><hr><h4>Upload directly to TV station library</h4><p>This upload does not need a playlist. Management can approve it for use.</p><label>Choose video files<input id="tv-library-files" type="file" accept="video/*,.mp4,.m4v,.mov,.webm,.mkv,.avi" multiple></label><p id="tv-library-upload-message" role="status">No direct TV uploads yet.</p><ul id="tv-library-upload-list"></ul><p id="tv-playlist-tracklist"></p><div class="playlist-actions"><button id="tv-playlist-play" type="button">▶ Preview playlist</button><button id="tv-playlist-pause" type="button">Ⅱ Pause</button><button id="tv-playlist-next" type="button">Next ▶</button></div><video id="tv-upload-preview" controls playsinline style="max-width:100%"></video><p>Playlist playback is a local preview, not a live programme switch.</p><a class="action" href="#library/mega_prime_tv">Open TV media library</a></article></div></section>';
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
   const outputStatus=document.querySelector('#radio-output-status'),onair=document.querySelector('#radio-onair'),onairLabel=document.querySelector('#radio-onair-label');
   const paintRadio=()=>{if(onair){onair.classList.toggle('on',radioOnAir);onair.classList.toggle('off',!radioOnAir);}if(onairLabel)onairLabel.textContent=radioOnAir?'ON AIR':'OFF AIR';if(outputStatus)outputStatus.textContent=radioOnAir?'ON AIR · Your station is live.':'OFF AIR · Your station is not live.';};
   const setRadioOutput=async()=>{const action=radioOnAir?'stop':'start';if(onair)onair.disabled=true;if(outputStatus)outputStatus.textContent=action==='start'?'Connecting…':'Going off air…';try{if(action==='start'&&(!room||radioStationConnected!==radioStation)){await connectRadio(false);if(!room||radioStationConnected!==radioStation)throw new Error('The radio mix could not connect. Please try again.');}const {data,error}=await db.functions.invoke('station-output-control',{body:{action,station:radioStation}});if(error||data?.error)throw new Error(await responseError(error,data,'Could not change station status.'));radioOnAir=action==='start';paintRadio();}catch(err){if(outputStatus)outputStatus.textContent=err.message||'Could not change station status.';}finally{if(onair)onair.disabled=false;}};
   if(outputStatus)db.functions.invoke('station-output-control',{body:{action:'status',station:radioStation}}).then(({data,error})=>{if(error||data?.error){outputStatus.textContent=data?.error||error?.message||'Output status unavailable.';return;}radioOnAir=data.status==='active';paintRadio();});
   onair?.addEventListener('click',setRadioOutput);
   const radioState=document.querySelector('#radio-state');if(radioState&&room)radioState.textContent='CONNECTED · Microphone is publishing.';if(musicEl)audioElement();
   // Playlist creation and uploads live inside the broadcast monitor.
   const playlistSelect=document.querySelector('#radio-playlist-select'),playlistMessage=document.querySelector('#radio-playlist-message');
   const playlistQuery=db.from('playlists').select('id,playlist_name,media_items,owner_id,station').eq('station',radioStation);
   (manager()?playlistQuery:playlistQuery.eq('owner_id',p().id)).order('created_at',{ascending:false}).then(({data,error})=>{
    if(error){if(playlistMessage)playlistMessage.textContent='Playlist loading failed: '+error.message;return;}
    playlistRows=data||[];
    if(playlistSelect){playlistSelect.replaceChildren(new Option('Choose a playlist',''));playlistRows.forEach(x=>playlistSelect.add(new Option(x.playlist_name,x.id)));if(playlistRows.some(x=>x.id===currentPlaylistId)){playlistSelect.value=currentPlaylistId;renderRadioPlaylist(playlistRows.find(x=>x.id===currentPlaylistId));}else currentPlaylistId='';}
   });
   const playlistForm=document.querySelector('#radio-playlist-create');
   if(playlistForm)playlistForm.onsubmit=async e=>{
    e.preventDefault();const title=String(new FormData(playlistForm).get('name')||'').trim();if(!title)return;
    const button=playlistForm.querySelector('button');button.disabled=true;
    const {data,error}=await db.from('playlists').insert({owner_id:p().id,station:radioStation,playlist_name:title,media_type:'audio',media_items:[]}).select('id,playlist_name,media_items,owner_id,station').single();
    button.disabled=false;
    if(error){if(playlistMessage)playlistMessage.textContent='Could not create playlist: '+error.message;return;}
    playlistRows.unshift(data);if(playlistSelect){playlistSelect.add(new Option(data.playlist_name,data.id));playlistSelect.value=data.id;}currentPlaylistId=data.id;renderRadioPlaylist(data);if(playlistMessage)playlistMessage.textContent='Playlist created. Now choose songs below to add to it.';
   };
   if(playlistSelect)playlistSelect.onchange=()=>{currentPlaylistId=playlistSelect.value;renderRadioPlaylist(playlistRows.find(x=>x.id===currentPlaylistId));};
   const approvedSelect=document.querySelector('#radio-approved-audio'),addApproved=document.querySelector('#radio-add-approved');
   if(approvedSelect)db.from('media_library').select('id,title').eq('station',radioStation).eq('is_published',true).eq('media_type','audio').order('title').then(({data,error})=>{
    approvedSelect.replaceChildren(new Option(error?'Library unavailable':data?.length?'Choose approved audio':'No approved audio yet',''));
    (data||[]).forEach(x=>approvedSelect.add(new Option(x.title,x.id)));
    if(error&&playlistMessage)playlistMessage.textContent=error.message;
   });
   if(addApproved)addApproved.onclick=async()=>{
    const pl=playlistRows.find(x=>x.id===currentPlaylistId),id=approvedSelect?.value;
    if(!pl||!id){if(playlistMessage)playlistMessage.textContent='Choose a playlist and an approved audio file first.';return;}
    addApproved.disabled=true;
    const items=Array.isArray(pl.media_items)?[...pl.media_items]:[];
    if(items.includes(id)){if(playlistMessage)playlistMessage.textContent='This audio is already in the playlist.';addApproved.disabled=false;return;}
    items.push(id);
    const {error}=await db.from('playlists').update({media_items:items,updated_at:new Date().toISOString()}).eq('id',pl.id);
    addApproved.disabled=false;
    if(error){if(playlistMessage)playlistMessage.textContent='Could not save playlist: '+error.message;return;}
    pl.media_items=items;if(playlistMessage)playlistMessage.textContent='Audio added to '+pl.playlist_name+'.';
    const box=document.querySelector('#radio-playlist-tracklist');if(box)box.textContent=items.length+' song(s) in '+pl.playlist_name;
   };
   const uploadSongs=document.querySelector('#radio-playlist-files');
   const renderRadioPlaylist=async pl=>{
    const box=document.querySelector('#radio-playlist-tracklist');if(!box)return;
    const ids=Array.isArray(pl?.media_items)?pl.media_items.map(x=>typeof x==='string'?x:x?.id).filter(Boolean):[];
    if(!ids.length){box.textContent=pl?'This playlist is empty. Upload songs above.':'Choose a playlist to see its songs.';return;}
    const {data,error}=await db.from('media_library').select('id,title').in('id',ids);
    if(error){box.textContent='Could not load playlist songs: '+error.message;return;}
    const byId=new Map((data||[]).map(x=>[x.id,x.title]));
    box.textContent=ids.map((x,i)=>(i+1)+'. '+(byId.get(x)||'Track unavailable')).join(' · ');
   };
   if(playlistSelect)playlistSelect.onchange=()=>{currentPlaylistId=playlistSelect.value;renderRadioPlaylist(playlistRows.find(x=>x.id===currentPlaylistId));};
   if(uploadSongs)uploadSongs.onchange=async e=>{
    const files=[...(e.target.files||[])],pl=playlistRows.find(x=>x.id===currentPlaylistId);
    if(!pl){if(playlistMessage)playlistMessage.textContent='First create or choose a playlist, then select the songs.';e.target.value='';return;}
    if(!files.length)return;
    uploadSongs.disabled=true;let items=Array.isArray(pl.media_items)?[...pl.media_items]:[],done=0;const failures=[];
    try{
     for(const file of files){
      if(!file.type?.startsWith('audio/')&&!/\.(mp3|m4a|aac|wav|ogg|flac|opus)$/i.test(file.name)){failures.push(file.name+': not a supported audio file');continue;}
      const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,'_'),path=p().id+'/'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2))+'/'+safe;
      if(playlistMessage)playlistMessage.textContent='Uploading '+file.name+'…';
      const storage=db.storage.from('station-media');
      const uploaded=await uploadStationFile(db,path,file,file.type||'audio/mpeg',percent=>{if(playlistMessage)playlistMessage.textContent='Uploading '+file.name+'… '+percent+'%';});
      if(uploaded.error){failures.push(file.name+': '+uploaded.error.message);continue;}
      const saved=await db.from('media_library').insert({station:radioStation,title:file.name.replace(/\.[^.]+$/,''),uploaded_by:p().id,media_type:'audio',file_url:path,is_published:false}).select('id,title,file_url').single();
      if(saved.error){await storage.remove([path]);failures.push(file.name+': '+saved.error.message);continue;}
      items.push(saved.data.id);done++;
     }
     if(done){
      const update=await db.from('playlists').update({media_items:items,updated_at:new Date().toISOString()}).eq('id',pl.id).select('id,media_items').single();
      if(update.error){if(playlistMessage)playlistMessage.textContent=done+' song file(s) uploaded, but playlist linking failed: '+update.error.message+' The uploaded files remain in your station library.';return;}
      pl.media_items=update.data.media_items||items;
     }
     await renderRadioPlaylist(pl);
     if(playlistMessage)playlistMessage.textContent=done+' song(s) successfully uploaded and added to '+pl.playlist_name+'.'+(failures.length?' Some files failed: '+failures.join(' | '):'');
    }catch(err){if(playlistMessage)playlistMessage.textContent='Upload stopped: '+(err?.message||'Unexpected upload error. Please try again.');}
    finally{uploadSongs.disabled=false;e.target.value='';}
   };
   const directFiles=document.querySelector('#radio-library-files'),directMessage=document.querySelector('#radio-library-upload-message'),directList=document.querySelector('#radio-library-upload-list');
   // Restore the broadcaster's recent library uploads whenever this screen is opened.
   if(directMessage)directMessage.textContent='Checking your recent station-library uploads…';
   db.from('media_library').select('id,title,is_published,created_at').eq('station',radioStation).eq('uploaded_by',p().id).order('created_at',{ascending:false}).limit(30).then(({data,error})=>{
    if(error){if(directMessage)directMessage.textContent='Could not load upload history: '+error.message;return;}
    if(directList){directList.replaceChildren();(data||[]).forEach(item=>{const li=document.createElement('li');li.textContent=item.title+' · '+(item.is_published?'Approved':'Pending management review');li.dataset.mediaId=item.id;directList.append(li);});}
    if(directMessage)directMessage.textContent=data?.length?data.length+' recent station-library upload(s) shown below.':'No station-library uploads have been saved for this station yet.';
   });
   if(directFiles)directFiles.onchange=async e=>{
    const files=[...(e.target.files||[])];if(!files.length)return;directFiles.disabled=true;let done=0;const failures=[];
    try{
     for(const file of files){
      if(!file.type?.startsWith('audio/')&&!/\.(mp3|m4a|aac|wav|ogg|flac|opus)$/i.test(file.name)){failures.push(file.name+': not a supported audio file');continue;}
      const safe=file.name.replace(/[^a-zA-Z0-9._-]/g,'_'),path=p().id+'/'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2))+'/'+safe;
      if(directMessage)directMessage.textContent='Uploading '+file.name+' to the station library…';
      const storage=db.storage.from('station-media'),uploaded=await uploadStationFile(db,path,file,file.type||'audio/mpeg',percent=>{if(directMessage)directMessage.textContent='Uploading '+file.name+'… '+percent+'%';});
      if(uploaded.error){failures.push(file.name+': '+uploaded.error.message);continue;}
      const saved=await db.from('media_library').insert({station:radioStation,title:file.name.replace(/\.[^.]+$/,''),uploaded_by:p().id,media_type:'audio',file_url:path,is_published:false}).select('id,title').single();
      if(saved.error){await storage.remove([path]);failures.push(file.name+': '+saved.error.message);continue;}
      done++;if(directList){const li=document.createElement('li');li.textContent=saved.data.title+' · Pending management review';directList.prepend(li);}
     }
     if(directMessage)directMessage.textContent=done+' file(s) saved directly to the station library.'+(failures.length?' Failed: '+failures.join(' | '):'');
    }catch(err){if(directMessage)directMessage.textContent='Upload stopped: '+(err?.message||'Unexpected upload error.');}
    finally{directFiles.disabled=false;e.target.value='';}
   };
   let playlistPlayIndex=0,playlistPlayItems=[];
   const playPlaylistItem=async i=>{
    if(i<0||i>=playlistPlayItems.length){if(playlistMessage)playlistMessage.textContent='Playlist finished.';return;}
    const track=playlistPlayItems[i],{data,error}=await db.storage.from('station-media').createSignedUrl(track.file_url,3600);
    if(error){if(playlistMessage)playlistMessage.textContent='Cannot play '+track.title+': '+error.message;return;}
    audioElement();musicEl.onended=()=>playPlaylistItem(i+1);musicEl.src=data.signedUrl;musicEl.load();
    try{await musicEl.play();playlistPlayIndex=i;const n=document.querySelector('#radio-now-playing');if(n)n.textContent='Playing: '+track.title;if(playlistMessage)playlistMessage.textContent='Playlist playing. Music is part of the live mix when the microphone is connected.';}
    catch{if(playlistMessage)playlistMessage.textContent='Tap Play playlist again to allow audio playback.';}
   };
   document.querySelector('#radio-playlist-play')?.addEventListener('click',async()=>{
    const pl=playlistRows.find(x=>x.id===currentPlaylistId);if(!pl){if(playlistMessage)playlistMessage.textContent='Choose a playlist first.';return;}
    const keys=Array.isArray(pl.media_items)?pl.media_items:[];if(!keys.length){if(playlistMessage)playlistMessage.textContent='This playlist has no songs. Upload songs first.';return;}
    const {data,error}=await db.from('media_library').select('id,title,file_url').in('id',keys);
    if(error){if(playlistMessage)playlistMessage.textContent='Could not load songs: '+error.message;return;}
    const byId=new Map((data||[]).map(x=>[x.id,x]));playlistPlayItems=keys.map(k=>byId.get(typeof k==='string'?k:k.id)).filter(Boolean);playlistPlayIndex=0;
    if(!playlistPlayItems.length){if(playlistMessage)playlistMessage.textContent='No playable songs found. Upload them again into this playlist.';return;}
    playPlaylistItem(0);
   });
   document.querySelector('#radio-playlist-pause')?.addEventListener('click',()=>{if(musicEl?.paused){musicEl.play().catch(()=>{});}else musicEl?.pause();});
   document.querySelector('#radio-playlist-next')?.addEventListener('click',()=>playPlaylistItem(playlistPlayIndex+1));

   const connectRadio=async withMic=>{
    const start=document.querySelector('#radio-start'),only=document.querySelector('#radio-music-only');
    if(start)start.disabled=true;if(only)only.disabled=true;
    const state=()=>document.querySelector('#radio-state');
    try{
     const sid=radioStation;
     if(room&&radioStationConnected===sid&&radioMixDestination){
      if(!withMic){micMuted=true;if(micGain)micGain.gain.value=0;return;}
      if(!mic){mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});micSource=audioCtx.createMediaStreamSource(mic);micGain=audioCtx.createGain();micSource.connect(micGain);micGain.connect(radioMixDestination);}
      micMuted=false;if(micGain)micGain.gain.value=Number(document.querySelector('#radio-mic')?.value||80)/100;
     }else{
      stopRoom();stopMedia(true);
      const {data,error}=await db.functions.invoke('station-live-token',{body:{station:sid,mode:'broadcaster'}});
      if(error||!data?.token||!data?.url)throw new Error(await responseError(error,data,'Broadcaster room service unavailable.'));
      const r=new Room({adaptiveStream:true,dynacast:true});await r.connect(data.url,data.token);room=r;radioStationConnected=sid;
      if(!audioCtx)audioCtx=new AudioContext();await audioCtx.resume();
      radioMixDestination=audioCtx.createMediaStreamDestination();
      micMuted=!withMic;
      if(withMic){
       try{mic=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});micSource=audioCtx.createMediaStreamSource(mic);micGain=audioCtx.createGain();micGain.gain.value=Number(document.querySelector('#radio-mic')?.value||80)/100;micSource.connect(micGain);micGain.connect(radioMixDestination);}
       catch(e){micMuted=true;if(state())state().textContent='Microphone unavailable; continuing with music only.';}
      }
      audioElement();if(!musicSource){musicSource=audioCtx.createMediaElementSource(musicEl);musicGain=audioCtx.createGain();musicSource.connect(musicGain);}
      musicGain.gain.value=Number(document.querySelector('#radio-music')?.value||60)/100;musicGain.connect(audioCtx.destination);musicGain.connect(radioMixDestination);
      await r.localParticipant.publishTrack(radioMixDestination.stream.getAudioTracks()[0],{name:'programme-mix',source:Track.Source.Microphone});
     }
     if(state())state().textContent=micMuted?'CONNECTED · Music-only mix; microphone muted.':'CONNECTED · Microphone and music mix.';
     const indicator=document.querySelector('#radio-mic-indicator');if(indicator){indicator.textContent=micMuted?'MIC MUTED':'MIC ON';indicator.className='mic-indicator '+(micMuted?'mic-off':'mic-on');}
    }catch(e){stop();notice=e.message||'Could not connect radio mix.';refresh();}
    finally{if(start)start.disabled=false;if(only)only.disabled=false;}
   };
   document.querySelector('#radio-start')?.addEventListener('click',()=>connectRadio(true));
   document.querySelector('#radio-music-only')?.addEventListener('click',()=>connectRadio(false));
   document.querySelector('#radio-mic')?.addEventListener('input',e=>{const n=document.querySelector('#radio-mic-level');if(n)n.textContent=e.target.value+'%';savePref(radioStation+'-mic',e.target.value);if(micGain)micGain.gain.value=micMuted?0:Number(e.target.value)/100;});
   document.querySelector('#radio-mute')?.addEventListener('click',e=>{micMuted=!micMuted;if(!mic&&micMuted){connectRadio(true);return;}if(micGain)micGain.gain.value=micMuted?0:Number(document.querySelector('#radio-mic')?.value||80)/100;e.currentTarget.textContent=micMuted?'Unmute microphone':'Mute microphone';const i=document.querySelector('#radio-mic-indicator');if(i){i.textContent=micMuted?'MIC MUTED':'MIC ON';i.className='mic-indicator '+(micMuted?'mic-off':'mic-on');}});
   document.querySelector('#radio-music')?.addEventListener('input',e=>{const n=document.querySelector('#radio-music-level');if(n)n.textContent=e.target.value+'%';savePref(radioStation+'-music',e.target.value);if(musicGain)musicGain.gain.value=Number(e.target.value)/100;});
   const stopButton=document.querySelector('#radio-stop');if(stopButton)stopButton.onclick=()=>{stop();const el=document.querySelector('#radio-state');if(el)el.textContent='OFF AIR · Programme mix stopped.';const indicator=document.querySelector('#radio-mic-indicator');if(indicator){indicator.textContent='MIC OFF';indicator.className='mic-indicator mic-off';}};
    document.querySelector('#radio-file')?.addEventListener('change',e=>{const f=e.target.files?.[0];if(f){audioElement();musicEl.src=URL.createObjectURL(f);musicEl.load();const m=document.querySelector('#radio-now-playing');if(m)m.textContent='Phone file ready: '+f.name+'. Press Play phone file.';}});
   document.querySelector('#radio-local-play')?.addEventListener('click',async()=>{try{if(!room||!radioMixDestination)await connectRadio(false);if(!musicGain&&audioCtx){audioElement();if(!musicSource){musicSource=audioCtx.createMediaElementSource(musicEl);musicGain=audioCtx.createGain();musicSource.connect(musicGain);musicGain.connect(audioCtx.destination);musicGain.connect(radioMixDestination);}}await audioCtx?.resume();await musicEl?.play();}catch(e){const m=document.querySelector('#radio-playlist-message');if(m)m.textContent='Could not play phone file: '+e.message;}});
   document.querySelector('#radio-local-pause')?.addEventListener('click',()=>musicEl?.pause());
    document.querySelector('#radio-library-media')?.addEventListener('change',async e=>{const option=e.target.selectedOptions[0];if(!option?.value)return;try{const {data,error}=await db.storage.from('station-media').createSignedUrl(option.dataset.fileUrl,3600);if(error)throw error;audioElement();musicEl.src=data.signedUrl;musicEl.load();if(musicGain)await musicEl.play().catch(()=>{});}catch(err){notice=err.message||'Could not load approved station audio.';refresh();}});
  }
  if(mode==='tv'){
   // Reattach the existing camera stream when returning to the TV console.
   const previewHolder=document.querySelector('#camera-preview');
   if(previewHolder&&camera&&camera.getVideoTracks().some(t=>t.readyState==='live')){
    const v=document.createElement('video');v.autoplay=true;v.muted=true;v.playsInline=true;v.srcObject=camera;v.style.width='100%';v.style.maxHeight='420px';v.style.objectFit='contain';previewHolder.replaceChildren(v);
    const cameraStatus=document.querySelector('#tv-camera-status');if(cameraStatus)cameraStatus.textContent='CAMERA CONNECTED · Your TV camera is still publishing.';
   }
   const tvMusicInput=document.querySelector('#tv-music-file');
   if(tvMusicInput)tvMusicInput.onchange=e=>{const f=e.target.files?.[0];if(!f)return;const player=tvAudioElement();player.src=URL.createObjectURL(f);player.load();const status=document.querySelector('#tv-camera-status');if(status)status.textContent='Background music ready: '+f.name+'. Connect the camera, then press Play background music.';};
   document.querySelector('#tv-music-level')?.addEventListener('input',e=>{const v=document.querySelector('#tv-music-level-value');if(v)v.textContent=e.target.value+'%';if(tvMusicGain)tvMusicGain.gain.value=Number(e.target.value)/100;});
   document.querySelector('#tv-music-play')?.addEventListener('click',async()=>{try{if(!room||!tvAudioDestination)throw new Error('Connect the TV camera first.');if(!tvMusicEl?.src)throw new Error('Choose a music file from your phone first.');if(!tvMusicSource){tvMusicSource=audioCtx.createMediaElementSource(tvMusicEl);tvMusicGain=audioCtx.createGain();tvMusicGain.gain.value=Number(document.querySelector('#tv-music-level')?.value||70)/100;tvMusicSource.connect(tvMusicGain);tvMusicGain.connect(tvAudioDestination);tvMusicGain.connect(audioCtx.destination);}await audioCtx.resume();await tvMusicEl.play();}catch(e){const status=document.querySelector('#tv-camera-status');if(status)status.textContent=e.message;}});
   document.querySelector('#tv-music-pause')?.addEventListener('click',()=>tvMusicEl?.pause());
   const tvMicLevel=document.querySelector('#tv-mic-level');
   if(tvMicLevel)tvMicLevel.addEventListener('input',e=>{const v=document.querySelector('#tv-mic-level-value');if(v)v.textContent=e.target.value+'%';savePref('mega_prime_tv-mic',e.target.value);if(tvMicGain)tvMicGain.gain.value=tvMicMuted?0:Number(e.target.value)/100;});
   document.querySelector('#tv-mic-mute')?.addEventListener('click',e=>{tvMicMuted=!tvMicMuted;if(tvMicGain)tvMicGain.gain.value=tvMicMuted?0:Number(document.querySelector('#tv-mic-level')?.value||80)/100;e.currentTarget.textContent=tvMicMuted?'Unmute TV microphone':'Mute TV microphone';const i=document.querySelector('#tv-mic-indicator');if(i){i.textContent=tvMicMuted?'MIC MUTED':'MIC ON';i.className='mic-indicator '+(tvMicMuted?'mic-off':'mic-on');}});
   if(camera&&camera.getAudioTracks().some(t=>t.readyState==='live')){const i=document.querySelector('#tv-mic-indicator');if(i){i.textContent=tvMicMuted?'MIC MUTED':'MIC ON';i.className='mic-indicator '+(tvMicMuted?'mic-off':'mic-on');}}
   programmeOptions('mega_prime_tv','tv-programme','tv-live-title','tv-live-presenter');
   document.querySelector('#tv-handover')?.addEventListener('click',()=>handover('mega_prime_tv','tv-programme','tv-handover-presenter','tv-handover-note','tv-handover-status'));
   const statusEl=document.querySelector('#tv-output-status'),onair=document.querySelector('#tv-onair'),onairLabel=document.querySelector('#tv-onair-label');
   const paintTv=()=>{if(onair){onair.classList.toggle('on',tvOnAir);onair.classList.toggle('off',!tvOnAir);}if(onairLabel)onairLabel.textContent=tvOnAir?'ON AIR':'OFF AIR';if(statusEl)statusEl.textContent=tvOnAir?'ON AIR · Mega Prime TV is live.':'OFF AIR · Mega Prime TV is not live.';};
   const outputRequest=async()=>{const action=tvOnAir?'stop':'start';if(onair)onair.disabled=true;if(statusEl)statusEl.textContent=action==='start'?'Connecting…':'Going off air…';try{if(action==='start'&&(!room||!camera?.getVideoTracks().some(t=>t.readyState==='live')))throw new Error('Connect the TV camera first. Keep the camera connected, then press ON AIR.');const {data,error}=await db.functions.invoke('station-output-control',{body:{action,station:'mega_prime_tv',layout:document.querySelector('#tv-live-layout')?.value||'studio-grid',lower_third:document.querySelector('#tv-live-lower')?.value||'',programme_title:document.querySelector('#tv-live-title')?.value||'',presenter_name:document.querySelector('#tv-live-presenter')?.value||'',ticker:document.querySelector('#tv-live-ticker')?.value||'',ticker_label:document.querySelector('#tv-live-ticker-label')?.value||''}});if(error||data?.error)throw new Error(await responseError(error,data,'Public TV output request failed.'));tvOnAir=action==='start';paintTv();}catch(err){if(statusEl)statusEl.textContent=err.message||'Public TV output request failed.';}finally{if(onair)onair.disabled=false;}};
   if(statusEl)db.functions.invoke('station-output-control',{body:{action:'status',station:'mega_prime_tv'}}).then(({data,error})=>{if(error||data?.error){statusEl.textContent=data?.error||error?.message||'Output status unavailable.';return;}tvOnAir=data.status==='active';paintTv();});
   onair?.addEventListener('click',outputRequest);
   document.querySelector('#tv-update-graphics')?.addEventListener('click',async e=>{
    const button=e.currentTarget,status=document.querySelector('#tv-graphics-status');button.disabled=true;if(status)status.textContent='Updating TV headlines and graphics…';
    try{
     const {data,error}=await db.functions.invoke('station-output-control',{body:{action:'update',station:'mega_prime_tv',layout:document.querySelector('#tv-live-layout')?.value||'studio-grid',lower_third:document.querySelector('#tv-live-lower')?.value||'',programme_title:document.querySelector('#tv-live-title')?.value||'',presenter_name:document.querySelector('#tv-live-presenter')?.value||'',ticker:document.querySelector('#tv-live-ticker')?.value||'',ticker_label:document.querySelector('#tv-live-ticker-label')?.value||''}});
     if(error||data?.error)throw new Error(await responseError(error,data,'Could not update TV graphics.'));
     if(status)status.textContent='Headlines and TV graphics updated. Public viewers will see the changes shortly.';
    }catch(err){if(status)status.textContent=err.message||'Could not update TV graphics.';}
    finally{button.disabled=false;}
   });
   const start=document.querySelector('#tv-camera');if(start)start.onclick=async()=>{
    if(camera?.getVideoTracks().some(t=>t.readyState==='live')&&room){const status=document.querySelector('#tv-camera-status');if(status)status.textContent='Camera is already connected.';return;}
    start.disabled=true;let local=null,connectedRoom=null;
    const statusText=t=>{const el=document.querySelector('#tv-camera-status');if(el)el.textContent=t;};
    try{
     stopRoom();stopMedia();statusText('Requesting camera permission…');
     try{local=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:cameraFacing}},audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});}
     catch(first){statusText('Trying camera without microphone…');local=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:cameraFacing}},audio:false});}
     const videoTrack=local.getVideoTracks()[0];if(!videoTrack)throw new Error('No camera video track found.');
     camera=local;const holder=document.querySelector('#camera-preview');
     if(holder){const v=document.createElement('video');v.autoplay=true;v.muted=true;v.playsInline=true;v.srcObject=local;v.style.width='100%';v.style.maxHeight='420px';v.style.objectFit='contain';holder.replaceChildren(v);holder.classList.add('camera-connected');v.play().catch(()=>{});}
     statusText('Camera preview ready. Connecting to TV room…');
     const {data,error}=await db.functions.invoke('station-live-token',{body:{station:'mega_prime_tv',mode:'broadcaster'}});
     if(error||!data?.token||!data?.url)throw new Error(await responseError(error,data,'TV room service unavailable.'));
     const r=new Room({adaptiveStream:true,dynacast:true});connectedRoom=r;await r.connect(data.url,data.token);room=r;
     await r.localParticipant.publishTrack(videoTrack,{name:'programme-camera',source:Track.Source.Camera});
     let audioWarning='';const audioTracks=local.getAudioTracks();
     if(!audioCtx)audioCtx=new AudioContext();await audioCtx.resume();
     tvAudioDestination=audioCtx.createMediaStreamDestination();
     if(audioTracks.length){
      try{
       tvMicSource=audioCtx.createMediaStreamSource(new MediaStream(audioTracks));tvMicGain=audioCtx.createGain();tvMicGain.gain.value=tvMicMuted?0:Number(document.querySelector('#tv-mic-level')?.value||80)/100;tvMicSource.connect(tvMicGain);tvMicGain.connect(tvAudioDestination);
      }catch(e){audioWarning=' · Microphone publishing failed: '+(e.message||'audio unavailable');}
     }else audioWarning=' · Microphone unavailable; video only.';
     try{await r.localParticipant.publishTrack(tvAudioDestination.stream.getAudioTracks()[0],{name:'programme-audio',source:Track.Source.Microphone});}catch(e){audioWarning+=' · Audio publishing failed: '+(e.message||'audio unavailable');}
     const indicator=document.querySelector('#tv-mic-indicator');if(indicator){const on=audioTracks.length&&!audioWarning&&!tvMicMuted;indicator.textContent=on?'MIC ON':tvMicMuted?'MIC MUTED':'MIC OFF';indicator.className='mic-indicator '+(on?'mic-on':'mic-off');}
     statusText('CAMERA CONNECTED · Video publishing to Mega Prime TV'+audioWarning);
     videoTrack.addEventListener('ended',()=>{if(camera===local)statusText('CAMERA ENDED · Reconnect the camera to resume video.');},{once:true});
     r.on(RoomEvent.Disconnected,()=>{if(room===r){room=null;statusText('TV room disconnected. Reconnect to resume publishing.');}});
    }catch(e){
     if(connectedRoom&&room!==connectedRoom)connectedRoom.disconnect().catch(()=>{});
     stop();statusText('CAMERA OFF · '+(e.message||'Camera or room unavailable.'));
     const holder=document.querySelector('#camera-preview');if(holder){holder.classList.remove('camera-connected');holder.replaceChildren(Object.assign(document.createElement('p'),{textContent:'Camera not connected. Check permissions and try again.'}));}
    }finally{const b=document.querySelector('#tv-camera');if(b)b.disabled=false;}
   };
   const flip=document.querySelector('#tv-flip');if(flip)flip.onclick=async()=>{
    const status=document.querySelector('#tv-camera-status');
    const liveVideo=()=>camera?.getVideoTracks().find(t=>t.readyState==='live');
    if(!liveVideo()||!room){if(status)status.textContent='Connect the camera first.';return;}
    const currentFacing=liveVideo().getSettings?.().facingMode||cameraFacing;
    const next=currentFacing==='environment'?'user':'environment';
    flip.disabled=true;
    const oldTrack=liveVideo(),pub=room.localParticipant.getTrackPublication(Track.Source.Camera);
    let replacement=null,oldStopped=false;
    try{
     if(!pub?.track||typeof pub.track.replaceTrack!=='function')throw new Error('The live camera track is not available to switch.');
     // Many Android phones cannot open both physical cameras at once. Release the
     // current video track before requesting the other lens.
     oldTrack.stop();oldStopped=true;
     const constraints=[{facingMode:{exact:next}},{facingMode:{ideal:next}}];
     let lastError=null;
     for(const video of constraints){
      try{replacement=await navigator.mediaDevices.getUserMedia({video,audio:false});break;}
      catch(err){lastError=err;}
     }
     if(!replacement)throw lastError||new Error('The selected camera is unavailable.');
     const newTrack=replacement.getVideoTracks()[0];
     if(!newTrack)throw new Error('The selected camera did not provide a video track.');
     await pub.track.replaceTrack(newTrack);
     camera.removeTrack(oldTrack);camera.addTrack(newTrack);
     replacement=null;
     cameraFacing=newTrack.getSettings?.().facingMode||next;
     const v=document.querySelector('#camera-preview video');
     if(v){v.srcObject=camera;await v.play().catch(()=>{});}
     if(status)status.textContent='CAMERA CONNECTED · '+(cameraFacing==='environment'?'Back':'Front')+' camera.';
    }catch(e){
     if(replacement)replacement.getTracks().forEach(t=>t.stop());
     if(oldStopped){
      try{
       const restored=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:currentFacing}},audio:false});
       const restoredTrack=restored.getVideoTracks()[0];
       if(restoredTrack&&pub?.track){await pub.track.replaceTrack(restoredTrack);camera.removeTrack(oldTrack);camera.addTrack(restoredTrack);cameraFacing=restoredTrack.getSettings?.().facingMode||currentFacing;const v=document.querySelector('#camera-preview video');if(v){v.srcObject=camera;v.play().catch(()=>{});}}
       else restored.getTracks().forEach(t=>t.stop());
      }catch(restoreError){if(status)status.textContent='Camera switch failed and the previous camera could not be restored. Reconnect the camera. '+(restoreError.message||'');}
     }
     if(status&&(!status.textContent.startsWith('Camera switch failed')))status.textContent='Could not switch camera: '+(e.message||'Camera unavailable. Try again or reconnect the camera.');
    }finally{flip.disabled=false;}
   };
   const stopButton=document.querySelector('#tv-stop');if(stopButton)stopButton.onclick=()=>{stop();const status=document.querySelector('#tv-camera-status');if(status)status.textContent='CAMERA OFF · Camera and microphone have stopped.';const micIndicator=document.querySelector('#tv-mic-indicator');if(micIndicator){micIndicator.textContent='MIC OFF';micIndicator.className='mic-indicator mic-off';}const preview=document.querySelector('#camera-preview');if(preview){preview.classList.remove('camera-connected');preview.replaceChildren(Object.assign(document.createElement('p'),{textContent:'Camera preview will appear here after you connect.'}));}};

   // TV playlists are stored separately from radio playlists; playback here is preview only.
   const tvStation='mega_prime_tv', sel=document.querySelector('#tv-playlist-select'), message=document.querySelector('#tv-playlist-message'), list=document.querySelector('#tv-playlist-tracklist'), video=document.querySelector('#tv-upload-preview'), approved=document.querySelector('#tv-approved-video');
   let rows=[], chosen='', clips=[], index=0;
   const say=t=>{if(message)message.textContent=t;};
   const show=()=>{const pl=rows.find(x=>x.id===chosen);if(list)list.textContent=pl?(Array.isArray(pl.media_items)?pl.media_items.length:0)+' video(s) in '+pl.playlist_name:'Choose a playlist.';};
   const query=db.from('playlists').select('id,playlist_name,media_items,owner_id,station').eq('station',tvStation);
   (manager()?query:query.eq('owner_id',p().id)).order('created_at',{ascending:false}).then(({data,error})=>{
    if(error){say('Playlist loading failed: '+error.message);return;}rows=data||[];if(sel){sel.replaceChildren(new Option('Choose a playlist',''));rows.forEach(x=>sel.add(new Option(x.playlist_name,x.id)));}show();
   });
   if(sel)sel.onchange=()=>{chosen=sel.value;show();};
   const form=document.querySelector('#tv-playlist-create');
   if(form)form.onsubmit=async e=>{
    e.preventDefault();const title=String(new FormData(form).get('name')||'').trim();if(!title)return;
    const b=form.querySelector('button');b.disabled=true;
    const {data,error}=await db.from('playlists').insert({owner_id:p().id,station:tvStation,playlist_name:title,media_type:'video',media_items:[]}).select('id,playlist_name,media_items,owner_id,station').single();b.disabled=false;
    if(error){say('Could not create playlist: '+error.message);return;}rows.unshift(data);chosen=data.id;sel?.add(new Option(data.playlist_name,data.id));if(sel)sel.value=chosen;form.reset();show();say('Playlist created. Add a video below.');
   };
   if(approved)db.from('media_library').select('id,title').eq('station',tvStation).eq('is_published',true).eq('media_type','video').order('title').then(({data,error})=>{
    approved.replaceChildren(new Option(error?'Library unavailable':data?.length?'Choose approved video':'No approved videos yet',''));(data||[]).forEach(x=>approved.add(new Option(x.title,x.id)));if(error)say(error.message);
   });
   const add=document.querySelector('#tv-add-video');
   if(add)add.onclick=async()=>{
    const pl=rows.find(x=>x.id===chosen),id=approved?.value;if(!pl||!id){say('Choose a playlist and approved video first.');return;}
    const items=Array.isArray(pl.media_items)?[...pl.media_items]:[];if(items.includes(id)){say('Video already in playlist.');return;}items.push(id);add.disabled=true;
    const {error}=await db.from('playlists').update({media_items:items,updated_at:new Date().toISOString()}).eq('id',pl.id);add.disabled=false;
    if(error){say('Could not save playlist: '+error.message);return;}pl.media_items=items;show();say('Video added.');
   };
   const tvLibraryFiles=document.querySelector('#tv-library-files'),tvLibraryMessage=document.querySelector('#tv-library-upload-message'),tvLibraryList=document.querySelector('#tv-library-upload-list');
   if(tvLibraryFiles)tvLibraryFiles.onchange=async e=>{
    const files=[...(e.target.files||[])];if(!files.length)return;tvLibraryFiles.disabled=true;let done=0;const failures=[];
    try{
     for(const file of files){
      const ext=(file.name.split('.').pop()||'').toLowerCase(),validVideo=file.type?.startsWith('video/')||['mp4','m4v','mov','webm','mkv','avi','ogv'].includes(ext);
      if(!validVideo){failures.push(file.name+': not a supported video file');continue;}
      const uuid=globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),safe=file.name.replace(/[^a-zA-Z0-9._-]/g,'_'),path=p().id+'/'+uuid+'/'+safe;
      const contentType=file.type||(ext==='mov'?'video/quicktime':ext==='webm'?'video/webm':'video/mp4');
      if(tvLibraryMessage)tvLibraryMessage.textContent='Uploading '+file.name+' to the TV library…';
      const storage=db.storage.from('station-media'),uploaded=await uploadStationFile(db,path,file,contentType,percent=>{if(tvLibraryMessage)tvLibraryMessage.textContent='Uploading '+file.name+'… '+percent+'%';});
      if(uploaded.error){failures.push(file.name+': '+uploaded.error.message);continue;}
      const saved=await db.from('media_library').insert({station:tvStation,title:file.name.replace(/\.[^.]+$/,''),uploaded_by:p().id,media_type:'video',file_url:path,is_published:false}).select('id,title').single();
      if(saved.error){await storage.remove([path]);failures.push(file.name+': '+saved.error.message);continue;}
      done++;if(tvLibraryList){const li=document.createElement('li');li.textContent=saved.data.title+' · Pending management review';tvLibraryList.prepend(li);}
     }
     if(tvLibraryMessage)tvLibraryMessage.textContent=done+' video(s) saved directly to the TV library.'+(failures.length?' Failed: '+failures.join(' | '):'');
    }catch(err){if(tvLibraryMessage)tvLibraryMessage.textContent='Upload stopped: '+(err?.message||'Unexpected upload error.');}
    finally{tvLibraryFiles.disabled=false;e.target.value='';}
   };
   const upload=document.querySelector('#tv-playlist-files');
   if(upload)upload.onchange=async e=>{
    const files=[...(e.target.files||[])],pl=rows.find(x=>x.id===chosen);if(!pl){say('Create or choose a playlist first.');upload.value='';return;}
    upload.disabled=true;let items=Array.isArray(pl.media_items)?[...pl.media_items]:[],done=0,fail=[];
    for(const file of files){
     const ext=(file.name.split('.').pop()||'').toLowerCase(),validVideo=file.type?.startsWith('video/')||['mp4','m4v','mov','webm','mkv','avi','ogv'].includes(ext);
     if(!validVideo){fail.push(file.name+' is not a supported video');continue;}
     const path=p().id+'/'+(globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2))+'/'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');
     const contentType=file.type||(ext==='mov'?'video/quicktime':ext==='webm'?'video/webm':'video/mp4');
     const storage=db.storage.from('station-media'),up=await uploadStationFile(db,path,file,contentType,percent=>say('Uploading '+file.name+'… '+percent+'%'));
     if(up.error){fail.push(up.error.message);continue;}
     const saved=await db.from('media_library').insert({station:tvStation,title:file.name.replace(/\.[^.]+$/,''),uploaded_by:p().id,media_type:'video',file_url:path,is_published:false}).select('id').single();
     if(saved.error){await storage.remove([path]);fail.push(saved.error.message);continue;}items.push(saved.data.id);done++;
    }
    const result=await db.from('playlists').update({media_items:items,updated_at:new Date().toISOString()}).eq('id',pl.id);upload.disabled=false;upload.value='';
    if(result.error){say('Videos uploaded but playlist save failed: '+result.error.message);return;}pl.media_items=items;show();say(done+' video(s) added.'+(fail.length?' Failed: '+fail.join('; '):''));
   };
   const play=async i=>{
    if(!video||i>=clips.length){say('Playlist preview finished.');return;}const clip=clips[i];const {data,error}=await db.storage.from('station-media').createSignedUrl(clip.file_url,3600);
    if(error){say('Cannot preview '+clip.title+': '+error.message);return;}index=i;video.src=data.signedUrl;video.onended=()=>play(i+1);try{await video.play();say('Previewing: '+clip.title);}catch{say('Tap play on the video to start preview.');}
   };
   document.querySelector('#tv-playlist-play')?.addEventListener('click',async()=>{
    const pl=rows.find(x=>x.id===chosen),keys=Array.isArray(pl?.media_items)?pl.media_items:[];if(!keys.length){say('Choose a playlist containing videos.');return;}
    const {data,error}=await db.from('media_library').select('id,title,file_url').in('id',keys);if(error){say(error.message);return;}
    const byId=new Map((data||[]).map(x=>[x.id,x]));clips=keys.map(k=>byId.get(typeof k==='string'?k:k.id)).filter(Boolean);if(!clips.length){say('No playable videos found.');return;}play(0);
   });
   document.querySelector('#tv-playlist-pause')?.addEventListener('click',()=>{if(video?.paused)video.play().catch(()=>{});else video?.pause();});
   document.querySelector('#tv-playlist-next')?.addEventListener('click',()=>play(index+1));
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
