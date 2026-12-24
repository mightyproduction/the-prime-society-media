import { Room, RoomEvent, Track } from 'livekit-client';

export function createStudioRoom({getDb,getProfile,esc,refresh,getStations}) {
 const ids=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 let room=null,station='',owner='',busy=false,status='',generation=0,muted=true,cameraOn=false,screenTrack=null;
 const allowed=id=>{const p=getProfile();return p?.active&&[p.role,...(p.additional_roles||[])].includes('broadcaster')&&ids.includes(id)&&(p.stations||[]).includes(id);};
 const name=id=>getStations().find(x=>x.station===id)?.station_name||id;
 function clearRemote(){
  document.querySelectorAll('[data-studio-remote]').forEach(el=>{try{el.pause?.();}catch{}el.srcObject=null;el.remove();});
 }
 function close(){
  generation++;const old=room;room=null;busy=false;muted=true;cameraOn=false;if(screenTrack){screenTrack.stop();screenTrack=null;}station='';owner='';
  if(old)old.disconnect().catch(()=>{});
  clearRemote();
 }
 function view(route){
  const id=route.split('/')[1];
  if(!allowed(id))return '<h1>Access denied</h1><a href="#studio">Back to studio</a>';
  return '<p><a href="#studio/'+id+'">Back to studio</a></p><h1>Broadcaster collaboration room</h1><h2>'+esc(name(id))+'</h2>'+
   '<p>Assigned broadcasters can talk and share camera video here. This is a private team room, separate from the public station transmission. Use headphones to prevent feedback.</p>'+
   (status?'<p role="status" class="notice">'+esc(status)+'</p>':'')+
   (room&&!busy?'<p><strong>Connected</strong></p><button id="room-mic">'+(muted?'Enable microphone':'Mute microphone')+'</button> <button id="room-camera">'+(cameraOn?'Turn camera off':'Turn camera on')+'</button> <button id="room-share">Share screen</button> <button id="room-leave">Leave room</button><p id="room-count"></p><div id="room-people"></div>':'<button id="room-join" '+(busy?'disabled':'')+'>'+(busy?'Connecting…':'Join collaboration room')+'</button>')+
   '<div id="room-video-grid" class="cards"></div><div id="room-audio"></div>';
 }
 function count(){
  const el=document.querySelector('#room-count'),people=document.querySelector('#room-people');
  if(el&&room)el.textContent='Other broadcasters connected: '+room.remoteParticipants.size;
  if(people&&room){people.replaceChildren();const heading=document.createElement('strong');heading.textContent='Connected team';people.append(heading);[room.localParticipant,...room.remoteParticipants.values()].forEach(person=>{const row=document.createElement('p');row.textContent=(person.identity||'Broadcaster')+(person===room.localParticipant?' (you)':'');people.append(row);});}
 }
 function attach(track,publication){
  const el=track.attach();el.dataset.studioRemote='true';
  if(track.kind===Track.Kind.Video){el.autoplay=true;el.playsInline=true;el.controls=false;el.style.width='100%';el.style.maxWidth='560px';el.style.borderRadius='12px';const card=document.createElement('div');card.className='studio-video-tile';card.dataset.studioRemote='true';const label=document.createElement('p');label.textContent=publication?.trackName||'Broadcaster camera';card.append(label,el);document.querySelector('#room-video-grid')?.append(card);}
  else {el.autoplay=true;el.style.display='none';document.querySelector('#room-audio')?.append(el);}
 }
 function bind(route){
  const id=route.startsWith('studio-room/')?route.split('/')[1]:'';
  if(!allowed(id)){if(station||room||busy){close();status='';}return;}
  if(station!==id||owner!==getProfile().id){close();station=id;owner=getProfile().id;status='';}
  const join=document.querySelector('#room-join');
  if(join)join.onclick=async()=>{
   if(busy||room)return;
   busy=true;status='';const g=generation;refresh();
   try{
    const {data,error}=await getDb().functions.invoke('broadcaster-room-token',{body:{station:id}});
    if(error||!data?.token||!data?.url)throw new Error(data?.error||'Room service unavailable. Configure the LiveKit backend.');
    if(g!==generation)return;
    const r=new Room({adaptiveStream:true,dynacast:true});room=r;
    r.on(RoomEvent.TrackSubscribed,(track,publication)=>attach(track,publication));
    r.on(RoomEvent.TrackUnsubscribed,track=>track.detach().forEach(el=>{el.pause?.();el.srcObject=null;el.remove();}));
    r.on(RoomEvent.ParticipantConnected,count).on(RoomEvent.ParticipantDisconnected,count);
    r.on(RoomEvent.Disconnected,()=>{if(room===r){close();status='Disconnected from collaboration room.';refresh();}});
    await r.connect(data.url,data.token);
    if(g!==generation){await r.disconnect();return;}
    busy=false;muted=true;cameraOn=false;status='Connected. Microphone and camera are off until you enable them.';refresh();
   }catch(e){if(g!==generation)return;close();station=id;owner=getProfile()?.id||'';status=e.message||'Could not join room.';refresh();}
  };
  const mic=document.querySelector('#room-mic');
  if(mic)mic.onclick=async()=>{if(!room)return;const r=room;mic.disabled=true;try{await r.localParticipant.setMicrophoneEnabled(muted);if(room===r){muted=!muted;status=muted?'Microphone muted.':'Microphone live in the private room.';}}catch{status='Microphone unavailable. Check browser permissions.';}refresh();};
  const cam=document.querySelector('#room-camera');
  if(cam)cam.onclick=async()=>{if(!room)return;const r=room;cam.disabled=true;try{await r.localParticipant.setCameraEnabled(!cameraOn);if(room===r){cameraOn=!cameraOn;status=cameraOn?'Camera live in the private room.':'Camera turned off.';}}catch{status='Camera unavailable. Check browser permissions.';}refresh();};
  const share=document.querySelector('#room-share');
  if(share)share.onclick=async()=>{if(!room||!navigator.mediaDevices?.getDisplayMedia)return;share.disabled=true;try{const stream=await navigator.mediaDevices.getDisplayMedia({video:true});const track=stream.getVideoTracks()[0];screenTrack=track;await room.localParticipant.publishTrack(track,{name:'broadcaster-screen-share',source:Track.Source.ScreenShare});track.addEventListener('ended',async()=>{if(room)await room.localParticipant.unpublishTrack(track).catch(()=>{});screenTrack=null;});status='Screen shared with the broadcaster team.';}catch(e){status=e.message||'Screen sharing was cancelled or unavailable.';}refresh();};
  const leave=document.querySelector('#room-leave');
  if(leave)leave.onclick=()=>{close();station=id;owner=getProfile().id;status='Left collaboration room.';refresh();};
  count();
 }
 return {view,bind};
}
