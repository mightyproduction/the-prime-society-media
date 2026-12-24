import { Room, RoomEvent, Track } from 'livekit-client';

export function createStudioRoom({getDb,getProfile,esc,refresh,getStations}) {
 const ids=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 let room=null, station='', owner='', busy=false, status='', generation=0, muted=true;
 const allowed=id=>{const p=getProfile();return p?.active && [p.role,...(p.additional_roles||[])].includes('broadcaster') && ids.includes(id) && (p.stations||[]).includes(id);};
 const name=id=>getStations().find(x=>x.station===id)?.station_name||id;
 function close(){
  generation++; const old=room;room=null;busy=false;muted=true;station='';owner='';
  if(old) old.disconnect().catch(()=>{});
  document.querySelectorAll('[data-studio-remote]').forEach(e=>e.remove());
 }
 function view(route){
  const id=route.split('/')[1];
  if(!allowed(id))return '<h1>Access denied</h1><a href="#studio">Back to studio</a>';
  return '<p><a href="#studio/'+id+'">Back to studio</a></p><h1>Private broadcaster room</h1><h2>'+esc(name(id))+'</h2><p>Only assigned broadcasters can join. Use headphones to prevent feedback. This room is not a public broadcast.</p>'+
  (status?'<p role="status" class="notice">'+esc(status)+'</p>':'')+
  (room&&!busy?'<p>Connected to private room.</p><button id="room-mic">'+(muted?'Enable microphone':'Mute microphone')+'</button> <button id="room-leave">Leave room</button><p id="room-count"></p>':'<button id="room-join" '+(busy?'disabled':'')+'>'+(busy?'Connecting…':'Join private room')+'</button>')+
  '<div id="room-audio"></div>';
 }
 function count(){const el=document.querySelector('#room-count');if(el&&room)el.textContent='Other broadcasters connected: '+room.remoteParticipants.size;}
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
    if(error||!data?.token||!data?.url)throw new Error('Room service unavailable. Check the streaming backend configuration.');
    if(g!==generation)return;
    const r=new Room({adaptiveStream:true});room=r;
    r.on(RoomEvent.TrackSubscribed,(track)=>{if(track.kind===Track.Kind.Audio){const el=track.attach();el.dataset.studioRemote='true';document.body.append(el);}});
    r.on(RoomEvent.TrackUnsubscribed,track=>track.detach().forEach(el=>el.remove()));
    r.on(RoomEvent.ParticipantConnected,count).on(RoomEvent.ParticipantDisconnected,count);
    r.on(RoomEvent.Disconnected,()=>{if(room===r){close();status='Disconnected from room.';refresh();}});
    await r.connect(data.url,data.token);
    if(g!==generation){await r.disconnect();return;}
    busy=false;muted=true;status='Connected. Your microphone is muted.';refresh();
   }catch(e){if(g!==generation)return;close();station=id;owner=getProfile()?.id||'';status=e.message||'Could not join room.';refresh();}
  };
  const mic=document.querySelector('#room-mic');
  if(mic)mic.onclick=async()=>{if(!room)return;const r=room;mic.disabled=true;try{await r.localParticipant.setMicrophoneEnabled(muted);if(room===r){muted=!muted;status=muted?'Microphone muted.':'Microphone enabled in private room.';}}catch{status='Microphone unavailable. Check browser permissions.';}refresh();};
  const leave=document.querySelector('#room-leave');if(leave)leave.onclick=()=>{close();station=id;owner=getProfile().id;status='Left private room.';refresh();};
  count();
 }
 return {view,bind};
}
