export function createStudio({getDb,getProfile,esc,refresh,getStations}){
 const ids=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 let station='',lists=[],media=[],loaded=false,loading=false,notice='',owner='',mic=null,player=null,queue=[],index=-1,volume=0.8,muted=false,epoch=0,transmission=null,streamUrl='';
 const p=()=>getProfile();
 const allowed=()=>p()?.active && [p().role,...(p().additional_roles||[])].includes('broadcaster');
 const stations=()=>ids.filter(x=>(p()?.stations||[]).includes(x));
 const name=id=>getStations().find(x=>x.station===id)?.station_name||id;
 const link=(path,label)=>'<a class="action" href="#'+path+'">'+esc(label)+'</a>';
 const msg=()=>notice?'<p role="status" class="notice">'+esc(notice)+'</p>':'';
 function stop(){if(player){player.pause();player.removeAttribute('src');player.load();player=null;}index=-1;}
 function release(){stop();if(mic){mic.getTracks().forEach(t=>t.stop());mic=null;}muted=false;}
 function view(route){
  if(!allowed())return '<h1>Access denied</h1><a href="#portal">Staff portal</a>';
  const id=route.split('/')[1];
  let out='<p><a href="#portal">Staff portal</a> · <a href="#studio">Studio</a></p>'+msg()+'<h1>Broadcaster Studio</h1>';
  if(!id)return out+stations().map(s=>'<article><h2>'+esc(name(s))+'</h2>'+link('studio/'+s,'Open studio')+'</article>').join('');
  if(!stations().includes(id))return out+'<p>Station access denied.</p>';
  out+='<h2>'+esc(name(id))+'</h2><p><a class="action" href="#studio-room/'+id+'">Private broadcaster room</a> <a class="action" href="#schedule">Programme guide / rundown</a></p><article><h3>Station transmission status</h3><p id="transmission-status">'+(transmission?'ON AIR':'OFF AIR')+'</p><button id="transmission-toggle">'+(transmission?'Stop transmission':'Start transmission')+'</button><p>This publishes station status and the configured stream address; it does not encode a live feed.</p></article><article><h3>Local microphone check</h3><p>Microphone: '+(mic?(muted?'Muted':'Enabled'):'Off')+'</p><button id="mic-toggle">'+(mic?'Release microphone':'Enable microphone')+'</button> '+(mic?'<button id="mic-mute">'+(muted?'Unmute':'Mute')+'</button>':'')+'<p>Local preview only. This does not broadcast to listeners.</p></article>';
  out+='<article><h3>Music preview</h3><p>Manual volume</p><input id="music-volume" type="range" min="0" max="100" value="'+Math.round(volume*100)+'"><button id="music-pause">Play / pause</button> <button id="music-next">Next</button> <button id="music-stop">Stop</button><p id="now-playing">'+esc(index>=0?queue[index]?.title:'Nothing playing')+'</p></article>';
  if(!loaded)return out+'<p>Loading playlists and approved media…</p>';
  const own=lists.filter(x=>x.station===id);
  out+='<article><h3>My playlists</h3><form id="playlist-new"><label>Playlist name<input name="name" required maxlength="100"></label><button>Create playlist</button></form>'+own.map(x=>'<div><strong>'+esc(x.playlist_name)+'</strong> <button class="load-list" data-id="'+esc(x.id)+'">Load</button><form class="save-list" data-id="'+esc(x.id)+'"><button>Save current queue to playlist</button></form></div>').join('')+'</article>';
  out+='<article><h3>Approved station media</h3>'+media.filter(x=>x.station===id&&x.is_published).map(x=>'<p>'+esc(x.title)+' <button class="add-track" data-id="'+esc(x.id)+'">Add to queue</button></p>').join('')+'</article>';
  out+='<article><h3>Current queue</h3>'+queue.map((x,i)=>'<p>'+esc(x.title)+' <button class="play-track" data-i="'+i+'">Play</button> <button class="remove-track" data-i="'+i+'">Remove</button></p>').join('')+'<button id="clear-queue">Clear queue</button></article>';
  return out+'<p>Live transmission, shared microphones and on-air controls require the streaming backend; they are not active in this preview.</p>';
 }
 function bind(route){
  const id=route.startsWith('studio/')?route.split('/')[1]:'';
  if(!allowed()||!stations().includes(id)){
   if(station){epoch++;release();station='';queue=[];loaded=false;loading=false;owner='';notice='';transmission=null;streamUrl='';}return;
  }
  const db=getDb();
  if(owner!==p().id||station!==id){epoch++;release();owner=p().id;station=id;queue=[];lists=[];media=[];loaded=false;loading=false;notice='';}
  const generation=epoch;
  if(!loaded&&!loading&&db){loading=true;Promise.all([db.from('station_transmissions').select('*').eq('station',id).eq('status','on_air').maybeSingle(),db.from('station_settings').select('stream_url').eq('station',id).maybeSingle(),db.from('playlists').select('*').eq('owner_id',owner).eq('station',id),db.from('media_library').select('*').eq('station',id).eq('is_published',true)]).then(([t,st,a,b])=>{if(generation!==epoch)return;loading=false;loaded=true;transmission=t.data||null;streamUrl=st.data?.stream_url||'';lists=a.data||[];media=b.data||[];notice=t.error?.message||st.error?.message||a.error?.message||b.error?.message||'';refresh();});}
  const el=s=>document.querySelector(s);
  const update=()=>{const n=el('#now-playing');if(n)n.textContent=index>=0?(queue[index]?.title||'Nothing playing'):'Nothing playing';};
  const play=async i=>{if(i<0||i>=queue.length)return;const track=queue[i];const {data,error}=await db.storage.from('station-media').createSignedUrl(track.file_url,3600);if(generation!==epoch)return;if(error){notice=error.message;refresh();return;}stop();index=i;player=new Audio(data.signedUrl);player.volume=volume;player.onended=()=>{if(index+1<queue.length)play(index+1);else{index=-1;update();}};try{await player.play();}catch{notice='Playback blocked. Press play to retry.';refresh();}update();};
  if(el('#transmission-toggle'))el('#transmission-toggle').onclick=async()=>{const button=el('#transmission-toggle');button.disabled=true;try{if(transmission){const {error}=await db.from('station_transmissions').update({status:'off_air',ended_at:new Date().toISOString()}).eq('id',transmission.id);if(error)throw error;transmission=null;notice='Station marked OFF AIR.';}else{const {data,error}=await db.from('station_transmissions').insert({station:id,started_by:owner,status:'on_air',stream_url:streamUrl||null}).select('*').single();if(error)throw error;transmission=data;notice='Station marked ON AIR.';}}catch(e){notice=e.message||'Could not change transmission status.';}refresh();};
  if(el('#mic-toggle'))el('#mic-toggle').onclick=async()=>{if(mic){mic.getTracks().forEach(t=>t.stop());mic=null;muted=false;refresh();return;}try{const stream=await navigator.mediaDevices.getUserMedia({audio:true});if(generation!==epoch){stream.getTracks().forEach(t=>t.stop());return;}mic=stream;notice='';}catch{notice='Microphone unavailable. Check browser permission and HTTPS.';}refresh();};
  if(el('#mic-mute'))el('#mic-mute').onclick=()=>{muted=!muted;mic?.getAudioTracks().forEach(t=>t.enabled=!muted);refresh();};
  if(el('#music-volume'))el('#music-volume').oninput=e=>{volume=Number(e.target.value)/100;if(player)player.volume=volume;};
  if(el('#music-pause'))el('#music-pause').onclick=()=>{if(!player){play(0);return;}if(player.paused)player.play().catch(()=>{});else player.pause();};
  if(el('#music-next'))el('#music-next').onclick=()=>play(index+1);
  if(el('#music-stop'))el('#music-stop').onclick=()=>{stop();update();};
  if(el('#clear-queue'))el('#clear-queue').onclick=()=>{stop();queue=[];refresh();};
  document.querySelectorAll('.add-track').forEach(b=>b.onclick=()=>{const x=media.find(t=>t.id===b.dataset.id);if(x)queue.push(x);refresh();});
  document.querySelectorAll('.play-track').forEach(b=>b.onclick=()=>play(Number(b.dataset.i)));
  document.querySelectorAll('.remove-track').forEach(b=>b.onclick=()=>{const i=Number(b.dataset.i);if(i===index)stop();else if(i<index)index--;queue.splice(i,1);refresh();});
  document.querySelectorAll('.load-list').forEach(b=>b.onclick=()=>{stop();const list=lists.find(x=>x.id===b.dataset.id);queue=(Array.isArray(list?.media_items)?list.media_items:[]).map(k=>media.find(x=>x.id===(typeof k==='string'?k:k.id))).filter(Boolean);refresh();});
  const save=async fn=>{try{const {error}=await fn();if(error)throw error;loaded=false;notice='Playlist saved.';}catch(e){notice=e.message||'Could not save playlist.';}refresh();};
  const f=el('#playlist-new');if(f)f.onsubmit=e=>{e.preventDefault();const n=String(new FormData(f).get('name')).trim();if(n)save(()=>db.from('playlists').insert({owner_id:owner,station:id,playlist_name:n,media_type:'mixed',media_items:queue.map(x=>x.id)}));};
  document.querySelectorAll('.save-list').forEach(f=>f.onsubmit=e=>{e.preventDefault();save(()=>db.from('playlists').update({media_items:queue.map(x=>x.id),updated_at:new Date().toISOString()}).eq('id',f.dataset.id).eq('owner_id',owner));});
 }
 return {view,bind};
}
