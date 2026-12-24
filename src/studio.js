export function createStudio({getDb,getProfile,esc,refresh,getStations}){
 const ids=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 let station='',lists=[],media=[],loaded=false,loading=false,notice='',owner='',player=null,queue=[],index=-1,volume=0.8,epoch=0;
 const p=()=>getProfile();
 const isManager=()=>p()?.active&&['director','manager'].includes(p().role);
 const allowed=()=>p()?.active && (isManager()||[p().role,...(p().additional_roles||[])].includes('broadcaster'));
 const stations=()=>ids.filter(x=>(p()?.stations||[]).includes(x));
 const name=id=>getStations().find(x=>x.station===id)?.station_name||id;
 const link=(path,label)=>'<a class="action" href="#'+path+'">'+esc(label)+'</a>';
 const msg=()=>notice?'<p role="status" class="notice">'+esc(notice)+'</p>':'';
 function stop(){if(player){player.pause();player.removeAttribute('src');player.load();player=null;}index=-1;}
 function release(){stop();}
 function view(route){
  if(!allowed())return '<h1>Access denied</h1><a href="#portal">Staff portal</a>';
  const id=route.split('/')[1];
  let out='<p><a href="#portal">Staff portal</a> · <a href="#studio">Studio</a></p>'+msg()+'<h1>Broadcaster Studio</h1>';
  if(!id)return out+stations().map(s=>'<article><h2>'+esc(name(s))+'</h2>'+link('studio/'+s,'Open studio')+'</article>').join('');
  if(!stations().includes(id))return out+'<p>Station access denied.</p>';
  out+='<h2>'+esc(name(id))+'</h2><p>'+link('production/'+(id==='mega_prime_tv'?'tv':'radio/'+id),id==='mega_prime_tv'?'Open Quick TV Studio':'Open Quick Radio Studio')+' '+link('studio-room/'+id,'Private broadcaster room')+' '+link('schedule','Programme guide / rundown')+'</p><article><h3>Live production</h3><p>Use the Quick Studio above to connect your microphone or camera and start the real public station output. This workspace is for approved media and your personal playlists; it does not change ON AIR status.</p></article>';
  if(!loaded)return out+'<p>Loading playlists and approved media…</p>';
  const own=lists.filter(x=>x.station===id);
  out+='<article><h3>'+(isManager()?'Station playlists':'My playlists')+'</h3><p>'+(isManager()?'Management can review and maintain playlists for this station.':'Your playlists are saved to your staff account.')+'</p><form id="playlist-new"><label>Playlist name<input name="name" required maxlength="100" placeholder="e.g. Morning Drive"></label><button>Create playlist</button></form>'+(own.length?own.map(x=>'<div class="playlist-row"><strong>'+esc(x.playlist_name)+'</strong><button class="load-list" data-id="'+esc(x.id)+'">Load playlist</button><form class="save-list" data-id="'+esc(x.id)+'"><button>Save current queue</button></form><button class="delete-list" data-id="'+esc(x.id)+'">Delete</button></div>').join(''):'<p>No playlists have been created for this station yet.</p>')+'</article>';
  out+='<article><h3>Approved station media</h3>'+media.filter(x=>x.station===id&&x.is_published).map(x=>'<p>'+esc(x.title)+' <button class="add-track" data-id="'+esc(x.id)+'">Add to queue</button></p>').join('')+'</article>';
  out+='<article><h3>Current queue</h3>'+queue.map((x,i)=>'<p>'+esc(x.title)+' <button class="play-track" data-i="'+i+'">Play</button> <button class="remove-track" data-i="'+i+'">Remove</button></p>').join('')+'<button id="clear-queue">Clear queue</button></article>';
  return out+'<p>Playlist preview only. Live publishing and ON AIR controls are in Quick Radio Studio or Quick TV Studio.</p>';
 }
 function bind(route){
  const id=route.startsWith('studio/')?route.split('/')[1]:'';
  if(!id)return;
  if(!allowed()||!stations().includes(id)){
   if(station){epoch++;release();station='';queue=[];loaded=false;loading=false;owner='';notice='';}return;
  }
  const db=getDb();
  if(owner!==p().id||station!==id){epoch++;release();owner=p().id;station=id;queue=[];lists=[];media=[];loaded=false;loading=false;notice='';}
  const generation=epoch;
  if(!loaded&&!loading&&db){loading=true;let playlistQuery=db.from('playlists').select('*').eq('station',id);if(!isManager())playlistQuery=playlistQuery.eq('owner_id',owner);Promise.all([playlistQuery.order('created_at',{ascending:false}),db.from('media_library').select('*').eq('station',id).eq('is_published',true)]).then(([a,b])=>{if(generation!==epoch)return;loading=false;loaded=true;lists=a.data||[];media=b.data||[];notice=a.error?.message||b.error?.message||'';refresh();});}
  const el=s=>document.querySelector(s);
  const update=()=>{const n=el('#now-playing');if(n)n.textContent=index>=0?(queue[index]?.title||'Nothing playing'):'Nothing playing';};
  const play=async i=>{if(i<0||i>=queue.length)return;const track=queue[i];const {data,error}=await db.storage.from('station-media').createSignedUrl(track.file_url,3600);if(generation!==epoch)return;if(error){notice=error.message;refresh();return;}stop();index=i;player=new Audio(data.signedUrl);player.volume=volume;player.onended=()=>{if(index+1<queue.length)play(index+1);else{index=-1;update();}};try{await player.play();}catch{notice='Playback blocked. Press play to retry.';refresh();}update();};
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
  const f=el('#playlist-new');if(f)f.onsubmit=e=>{e.preventDefault();const n=String(new FormData(f).get('name')).trim();if(n)save(()=>db.from('playlists').insert({owner_id:owner,station:id,playlist_name:n,media_type:id==='mega_prime_tv'?'video':'audio',media_items:queue.map(x=>x.id)}));};
  document.querySelectorAll('.save-list').forEach(f=>f.onsubmit=e=>{e.preventDefault();let q=db.from('playlists').update({media_items:queue.map(x=>x.id),updated_at:new Date().toISOString()}).eq('id',f.dataset.id);if(!isManager())q=q.eq('owner_id',owner);save(()=>q);});
  document.querySelectorAll('.delete-list').forEach(b=>b.onclick=()=>{if(!confirm('Delete this playlist?'))return;let q=db.from('playlists').delete().eq('id',b.dataset.id);if(!isManager())q=q.eq('owner_id',owner);save(()=>q);});
 }
 return {view,bind,stop:()=>{epoch++;release();station='';queue=[];loaded=false;loading=false;owner='';}};
}
