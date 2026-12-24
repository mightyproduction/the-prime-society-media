import { createStudioRoom } from './studio-room.js';
import { createProduction } from './production.js';
import { createOutput } from './output.js';
import { createSchedule } from './schedule.js';
import { createStudio } from './studio.js';
import { createLibrary } from './library.js';
import { createNewsroom } from './newsroom.js';
import { createSocial } from './social.js';
import { createManagement } from './management.js';
import './management.css';
import { createClient } from '@supabase/supabase-js';
import './style.css';
import { Room, RoomEvent, Track } from 'livekit-client';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
const db = url && key ? createClient(url, key) : null;
const root = document.querySelector('#app');
const stations = [
  {station:'mega_prime_radio', station_name:'Mega Prime Radio', description:'Sauti ya Habari na Burudani'},
  {station:'midul_pes_radio', station_name:'Midul Pes Radio', description:''},
  {station:'mega_prime_tv', station_name:'Mega Prime TV', description:'Fresh Eyes on Every News'}
];
let session = null, profile = null, settings = [], message = '', route = location.hash.slice(1) || 'home';
let publicLiveRoom = null, publicStationTimer = null, publicStationRequest = 0;
function stopPublicPlayer(){
 if(publicStationTimer){clearInterval(publicStationTimer);publicStationTimer=null;}
 const room=publicLiveRoom;publicLiveRoom=null;
 if(room)room.disconnect().catch(()=>{});
 publicStationRequest++;
}
function mountPublicPlayer(stationId){
 stopPublicPlayer();
 const request=++publicStationRequest;
 let tvStage=null,metadata={},trackCount=0;
 const isTv=stationId==='mega_prime_tv';
 function arrangeTv(){
  if(!tvStage)return;
  const grid=tvStage.querySelector('.tv-video-grid');
  const tiles=[...grid.querySelectorAll('.tv-video-tile')];
  const reporter=tiles.find(x=>x.dataset.reporter==='true');
  const layout=['studio-grid','reporter-side-by-side','reporter-full'].includes(metadata.tv_layout)?metadata.tv_layout:'studio-grid';
  tvStage.classList.remove('studio-grid','reporter-side-by-side','reporter-full');tvStage.classList.add(layout);
  tiles.forEach(x=>{x.style.display='';x.style.gridColumn='';x.style.gridRow='';});
  // A lone studio camera must occupy the entire screen, never half a split layout.
  if(tiles.length===1){tiles[0].style.gridColumn='1 / -1';tiles[0].style.gridRow='1 / -1';return;}
  if(layout==='reporter-full'){
   const focus=reporter||tiles[0];
   tiles.forEach(x=>{if(x!==focus)x.style.display='none';});
   if(focus){focus.style.gridColumn='1';focus.style.gridRow='1';}
  }else if(layout==='reporter-side-by-side'&&reporter){
   reporter.style.gridColumn='1';reporter.style.gridRow='1 / span 3';
   tiles.filter(x=>x!==reporter).forEach(x=>{x.style.gridColumn='2';});
  }
 }
 function createTvStage(holder){
  if(tvStage)return tvStage;
  const layout=['studio-grid','reporter-side-by-side','reporter-full'].includes(metadata.tv_layout)?metadata.tv_layout:'studio-grid';
  tvStage=document.createElement('div');tvStage.className='tv-stage '+layout;
  const grid=document.createElement('div');grid.className='tv-video-grid';
  const bug=document.createElement('div');bug.className='tv-station-bug';if(metadata.logo_url){const logo=document.createElement('img');logo.src=metadata.logo_url;logo.alt='Station logo';bug.append(logo);}else{bug.textContent='THE PRIME SOCIETY';}
  const programme=document.createElement('div');programme.className='tv-programme-overlay';
  const title=document.createElement('strong');title.textContent=metadata.programme_title||'';
  const presenter=document.createElement('span');presenter.textContent=metadata.presenter_name?'PRESENTED BY '+metadata.presenter_name.toUpperCase():'';
  programme.append(title,presenter);
  const lower=document.createElement('div');lower.className='tv-lower-third';
  if(metadata.lower_third){const tag=document.createElement('small');tag.textContent='LIVE FROM';const place=document.createElement('strong');place.textContent=metadata.lower_third;lower.append(tag,place);}
  const ticker=document.createElement('div');ticker.className='tv-news-ticker';
  if(metadata.ticker){if(metadata.ticker_label){const tag=document.createElement('strong');tag.textContent=metadata.ticker_label;ticker.append(tag);}const text=document.createElement('span');text.textContent=metadata.ticker;ticker.append(text);}
  tvStage.append(grid,bug,programme,lower,ticker);holder.replaceChildren(tvStage);
  return tvStage;
 }
 function updateTvStageGraphics(){
  if(!tvStage)return;
  const programme=tvStage.querySelector('.tv-programme-overlay');
  if(programme){
   programme.replaceChildren();
   const title=document.createElement('strong');title.textContent=metadata.programme_title||'';
   const presenter=document.createElement('span');presenter.textContent=metadata.presenter_name?'PRESENTED BY '+metadata.presenter_name.toUpperCase():'';
   programme.append(title,presenter);
   programme.style.display=(metadata.programme_title||metadata.presenter_name)?'block':'none';
  }
  const lower=tvStage.querySelector('.tv-lower-third');
  if(lower){lower.replaceChildren();if(metadata.lower_third){const tag=document.createElement('small');tag.textContent='LIVE FROM';const place=document.createElement('strong');place.textContent=metadata.lower_third;lower.append(tag,place);}lower.style.display=metadata.lower_third?'flex':'none';}
  const ticker=tvStage.querySelector('.tv-news-ticker');
  if(ticker){ticker.replaceChildren();if(metadata.ticker){if(metadata.ticker_label){const tag=document.createElement('strong');tag.textContent=metadata.ticker_label;ticker.append(tag);}const text=document.createElement('span');text.textContent=metadata.ticker;ticker.append(text);}ticker.style.display=metadata.ticker?'flex':'none';}
 }
 const refreshPlayer=async()=>{
  if(route!=='station/'+stationId||request!==publicStationRequest)return;
  const status=document.querySelector('#stream-status'),holder=document.querySelector('#player');
  if(!status||!holder||!db)return;
  const {data,error}=await db.from('station_transmissions').select('id,status,tv_layout,lower_third,programme_title,presenter_name,ticker,ticker_label').eq('station',stationId).eq('status','on_air').order('started_at',{ascending:false}).limit(1).maybeSingle();
  if(request!==publicStationRequest||route!=='station/'+stationId)return;
  if(error){status.textContent='Live status is temporarily unavailable.';return;}
  if(!data){
   status.textContent='OFF AIR · This station is not broadcasting at the moment.';
   const indicator=document.querySelector('#station-live-indicator');if(indicator)indicator.textContent='OFF AIR';
   const old=publicLiveRoom;publicLiveRoom=null;if(old)old.disconnect().catch(()=>{});
   holder.replaceChildren();tvStage=null;trackCount=0;return;
  }
  if(publicLiveRoom){
   if(isTv){metadata={...metadata,tv_layout:data.tv_layout||'studio-grid',lower_third:data.lower_third||'',programme_title:data.programme_title||'',presenter_name:data.presenter_name||'',ticker:data.ticker||'',ticker_label:data.ticker_label||''};updateTvStageGraphics();arrangeTv();}
   status.textContent='ON AIR · '+(trackCount?'Receiving live '+(isTv?'television picture.':'radio audio.'):'Waiting for the live programme media…');return;
  }
  status.textContent='ON AIR · Checking live programme media…';
  const liveIndicator=document.querySelector('#station-live-indicator');if(liveIndicator)liveIndicator.textContent='ON AIR';
  const {data:access,error:accessError}=await db.functions.invoke('station-live-token',{body:{station:stationId,mode:'listener'}});
  if(request!==publicStationRequest||route!=='station/'+stationId)return;
  if(accessError||!access?.token||!access?.url){
   let detail=access?.error||accessError?.message||'No live programme is available at the moment.';
   if(accessError?.context?.json){try{const body=await accessError.context.json();detail=body.error||detail;}catch{}}
   status.textContent=detail;
   return;
  }
  metadata=access.metadata||{};
  if(isTv)createTvStage(holder);
  const room=new Room({adaptiveStream:true,dynacast:true});
  room.on(RoomEvent.TrackSubscribed,(track,publication,participant)=>{
   if(request!==publicStationRequest)return;
   trackCount++;
   const element=track.attach();
   element.dataset.liveStationTrack='true';
   if(track.kind===Track.Kind.Video){
     element.autoplay=true;element.playsInline=true;element.controls=false;element.muted=true;
     element.style.width='100%';element.style.height='100%';element.style.objectFit='cover';
     if(isTv){
      const tile=document.createElement('div');tile.className='tv-video-tile';
      tile.dataset.reporter=String(participant?.identity||'').startsWith('reporter-')?'true':'false';
      const label=document.createElement('span');label.textContent=tile.dataset.reporter==='true'?'LIVE REPORTER':(participant?.name||'STUDIO CAMERA');
      tile.append(label,element);
      const stage=createTvStage(holder);stage.querySelector('.tv-video-grid').append(tile);arrangeTv();
     }else{element.className='reporter-video';holder.append(element);}
   }else{
    element.autoplay=true;element.controls=!isTv;element.playsInline=true;element.style.width='100%';
    if(isTv)element.style.display='none';
    holder.append(element);
    if(!isTv){element.addEventListener('error',()=>{if(status)status.textContent='Live audio track connected, but the browser could not play it. Tap the audio player controls to retry.';});element.play?.().catch(()=>{if(status)status.textContent='Connected to Mega Prime Radio. Tap the audio player Play button to start listening.';});}
   }
   status.textContent='ON AIR · Receiving live '+(isTv?'television picture.':'radio audio.');
  });
  room.on(RoomEvent.TrackUnsubscribed,track=>{
   trackCount=Math.max(0,trackCount-1);
    track.detach().forEach(el=>{el.pause?.();el.srcObject=null;el.closest?.('.tv-video-tile')?.remove();el.remove();});
   if(tvStage)arrangeTv();
   if(!trackCount&&status)status.textContent='ON AIR · Waiting for live programme media…';
  });
  room.on(RoomEvent.Disconnected,()=>{
    if(publicLiveRoom===room){publicLiveRoom=null;trackCount=0;holder.replaceChildren();tvStage=null;if(status)status.textContent='Live connection lost. Reconnecting…';}
  });
  try{
   await room.connect(access.url,access.token);
   if(request!==publicStationRequest){await room.disconnect();return;}
   publicLiveRoom=room;
   status.textContent='ON AIR · '+(trackCount?'Receiving live '+(isTv?'television picture.':'radio audio.'):'Connected; waiting for live programme media…');
  }catch(error){
   await room.disconnect().catch(()=>{});
   status.textContent='Live connection failed: '+(error?.message||'Please check your connection and try again.');
  }
 };
 refreshPlayer();publicStationTimer=setInterval(refreshPlayer,15000);
}
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const roles = () => profile ? [profile.role, ...(profile.additional_roles || [])] : [];
const management = () => profile?.active && ['director','manager'].includes(profile.role);
function go(path) { if(location.hash.slice(1) === path) { route=path; render(); } else location.hash=path; }
function header() { const siteLogo=publicPages.find(p=>p.slug==='home')?.content?.brand_logo||publicPages.find(p=>p.content?.brand_logo)?.content?.brand_logo; return `<header><a class="brand" href="#home">${siteLogo?`<img class="brand-logo" src="${esc(siteLogo)}" alt="The Prime Society logo">`:'<span class="mark">P</span>'}<span>The Prime Society<small>RADIO · TELEVISION · ENTERTAINMENT</small></span></a><button class="nav-toggle" id="nav-toggle" type="button" aria-expanded="false" aria-controls="site-nav">Menu</button><nav id="site-nav"><a href="#home">Home</a><a href="#stations">Stations</a><a href="#page/programmes">Programmes</a><a href="#page/presenters">Presenters</a><a href="#page/news">News</a><a href="#page/about">About</a><a href="#page/contact">Contact</a><a class="portal-link" href="#portal">Staff Portal</a></nav></header>`; }
function stationCards() { return `<div class="cards">${stations.map(s=>{const v=settings.find(x=>x.station===s.station)||s;const pageLogo=publicPages.find(p=>p.slug===s.station.replaceAll('_','-'))?.content?.brand_logo;const logo=v.logo_url||pageLogo;return `<article>${logo?`<img class="station-logo" src="${esc(logo)}" alt="${esc(v.station_name)} logo" loading="lazy">`:''}${v.display_photo?`<img class="station-art" src="${esc(v.display_photo)}" alt="${esc(v.station_name)}">`:``}<div class="eyebrow">${s.station==='mega_prime_tv'?'TELEVISION':'RADIO'}</div><h2>${esc(v.station_name)}</h2><p>${esc(v.description)}</p><a class="action" href="#station/${s.station}">Open station</a></article>`}).join('')}</div>`; }
const admin = createManagement({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getSettings:()=>settings,reloadSettings:async()=>{if(db){const r=await db.from('station_settings').select('*');if(!r.error)settings=r.data||[];}}});
const newsroom=createNewsroom({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getStations:()=>settings.length?settings:stations});
const social=createSocial({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getStations:()=>settings.length?settings:stations});
const library=createLibrary({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getStations:()=>settings.length?settings:stations});
const studio=createStudio({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getStations:()=>settings.length?settings:stations});
const studioRoom=createStudioRoom({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getStations:()=>settings.length?settings:stations});
const production=createProduction({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getStations:()=>settings.length?settings:stations});
const output=createOutput({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getStations:()=>settings.length?settings:stations});
const schedule=createSchedule({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getStations:()=>settings.length?settings:stations});
let publicPages=[],publicNews=[],publicPresenters=[],publicNewsLoaded=false,publicNewsLoading=false,publicPresentersLoaded=false,publicPresentersLoading=false;
function render() {
 let content='';
  if(route==='home') {const home=publicPages.find(x=>x.slug==='home');const heading=home?.content?.heading||'Every voice. Every story. One society.';const intro=home?.content?.body||'Discover trusted news, engaging radio and television, and the people bringing every story to life.';content=`<section class="hero hero-home"><div class="eyebrow">THE PRIME SOCIETY · RADIO · TELEVISION · ENTERTAINMENT</div><h1>${esc(heading).replace(/\n/g,'<br>')}</h1><p>${esc(intro)}</p><div class="hero-actions"><a class="action" href="#stations">Explore our stations</a><a class="secondary-action" href="#page/news">Latest news</a></div></section><section class="station-section"><div class="section-heading"><div class="eyebrow">TUNE IN · WATCH LIVE</div><h2>Our stations</h2><p>Choose the station you want to explore.</p></div>${stationCards()}</section>`;}
  else if(route==='stations') content=`<section class="hero"><div class="eyebrow">THE PRIME SOCIETY</div><h1>Our stations</h1><p>Radio and television, brought together in one place.</p></section>${stationCards()}`;
 else if(route.startsWith('station/')) {
  const id=route.split('/')[1], s=settings.find(x=>x.station===id)||stations.find(x=>x.station===id);
  const page=publicPages.find(p=>p.slug===id.replaceAll('_','-'));const stationLogo=s.logo_url||page?.content?.brand_logo;content=s?`<section class="hero station-hero">${s.display_photo?`<img class="station-art station-hero-photo" src="${esc(s.display_photo)}" alt="${esc(s.station_name)}">`:`` }<div class="eyebrow">STATION · <span id="station-live-indicator">CHECKING LIVE STATUS</span></div><h1>${esc(s.station_name)}</h1><p>${esc(s.description)}</p></section><article>${stationLogo?`<img class="station-logo" src="${esc(stationLogo)}" alt="Station logo">`:``}${s.headline?`<div class="station-headline"><strong>HEADLINE</strong> ${esc(s.headline)}</div>`:``}<h2>Listen / Watch</h2><p id="stream-status">Checking station transmission…</p><div id="player"></div></article>`:'<p>Station not found.</p>';

 } else if(route==='manage/programmes' || route.startsWith('manage/programmes/')) {
  const scheduleRoute=route.replace(/^manage\/programmes/, 'schedule');
  content=management()?schedule.view(scheduleRoute,true):'<article><h1>Access denied</h1><a href="#portal">Staff portal</a></article>';
 } else if(route==='manage' || route.startsWith('manage/')) {
  content=management()?admin.view(route):'<article><h1>Access denied</h1><a href="#portal">Staff portal</a></article>';
 } else if(route==='broadcast') {
  const allowed=profile?.active&&(management()||roles().includes('broadcaster')||roles().includes('news_anchor'));
  content=allowed?'<section class="hero"><div class="eyebrow">THE PRIME SOCIETY · LIVE OPERATIONS</div><h1>Broadcast control room</h1><p>Choose a station, connect your microphone or camera, and control its public output. Your live room remains connected while you visit other website pages.</p></section><div class="broadcast-station-grid"><article><div class="eyebrow">RADIO</div><h2>Mega Prime Radio</h2><p>Microphone, music mixer, public ON AIR controls.</p><a class="action" href="#production/radio/mega_prime_radio">🎙️ Open station monitor</a></article><article><div class="eyebrow">RADIO</div><h2>Midul Pes Radio</h2><p>Microphone, music mixer, public ON AIR controls.</p><a class="action" href="#production/radio/midul_pes_radio">🎙️ Open station monitor</a></article><article><div class="eyebrow">TELEVISION</div><h2>Mega Prime TV</h2><p>Camera, microphone and public ON AIR controls.</p><a class="action" href="#production/tv">📺 Open TV monitor</a></article></div>':'<article><h1>Access denied</h1><p>Broadcast access is for authorised management and broadcasters.</p><a href="#portal">Staff portal</a></article>';
 } else if(route==='social') {
  content=social.view();
 } else if(route==='output') {
  content=output.view();
 } else if(route==='schedule'||route.startsWith('schedule/')) {
  content=schedule.view(route);
 } else if(route.startsWith('production/')) {
  content=production.view(route);
 } else if(route.startsWith('studio-room/')) {
  content=studioRoom.view(route);
 } else if(route==='studio' || route.startsWith('studio/')) {
  content=studio.view(route);
 } else if(route==='library' || route.startsWith('library/')) {
  content=library.view(route);
 } else if(route==='newsroom' || route.startsWith('newsroom/')) {
  content=newsroom.view(route);
 } else if(route.startsWith('page/')) {
  const slug=route.slice(5),p=publicPages.find(x=>x.slug===slug),heading=p?.content?.heading||p?.title||'The Prime Society';
  if(slug==='news'){
   if(!publicNewsLoaded&&!publicNewsLoading&&db){publicNewsLoading=true;db.from('news_articles').select('id,title,summary,body,image_url,created_at').eq('published',true).order('created_at',{ascending:false}).limit(30).then(({data,error})=>{publicNewsLoading=false;publicNewsLoaded=true;publicNews=data||[];if(error)message='News is temporarily unavailable.';render();});}
   const cards=publicNews.map(n=>'<article>'+(n.image_url?'<img class="news-image" src="'+esc(n.image_url)+'" alt="'+esc(n.title)+'" loading="lazy">':'')+'<div class="eyebrow">'+esc(new Date(n.created_at).toLocaleDateString())+'</div><h2>'+esc(n.title)+'</h2><p>'+esc(n.summary||'')+'</p><details><summary>Read full story</summary><p class="page-body">'+esc(n.body||'')+'</p></details></article>').join('');
   content='<section class="hero"><h1>'+esc(heading)+'</h1><p>'+esc(p?.content?.body||'News and updates from The Prime Society.')+'</p></section>'+(!publicNewsLoaded?'<p>Loading latest news…</p>':cards||'<article><p>No news articles have been published yet.</p></article>');
  } else if(slug==='programmes'){content=schedule.view('schedule',false);}
  else if(slug==='presenters'){
   if(!publicPresentersLoaded&&!publicPresentersLoading&&db){publicPresentersLoading=true;db.from('profiles').select('id,full_name,role,additional_roles,stations,photo_url,biography').order('full_name').then(({data,error})=>{publicPresentersLoading=false;publicPresentersLoaded=true;publicPresenters=data||[];if(error)message='Presenter profiles are temporarily unavailable.';render();});}
   const cards=publicPresenters.map(x=>'<article>'+(x.photo_url?'<img class="presenter-photo" src="'+esc(x.photo_url)+'" alt="'+esc(x.full_name)+'" loading="lazy">':'')+'<h2>'+esc(x.full_name)+'</h2><p>'+esc([x.role,...(x.additional_roles||[])].filter(role=>['broadcaster','news_anchor'].includes(role)).map(role=>role.replaceAll('_',' ')).join(' · '))+'</p><p>'+esc((x.stations||[]).map(id=>stations.find(st=>st.station===id)?.station_name||id).join(' · '))+'</p><p>'+esc(x.biography||'')+'</p></article>').join('');
   content='<section class="hero"><h1>'+esc(heading)+'</h1><p>'+esc(p?.content?.body||'Meet the broadcasters and news anchors bringing our stations to life.')+'</p></section>'+(!publicPresentersLoaded?'<p>Loading presenter profiles…</p>':cards||'<article><p>Presenter profiles will appear here as management adds them.</p></article>');
  } else if(slug==='contact'){content='<section class="hero"><h1>'+esc(heading)+'</h1><p>'+esc(p?.content?.body||'Send our team a message using the form below.')+'</p></section><article><form id="contact-form"><label>Your name<input name="name" required maxlength="100" autocomplete="name"></label><label>Email address<input name="email" type="email" required maxlength="254" autocomplete="email"></label><label>Subject<input name="subject" required maxlength="160"></label><label>Message<textarea name="message" required maxlength="5000" rows="6"></textarea></label><p id="contact-status" role="status"></p><button>Send message</button></form></article>';}
  else content=p?'<article><h1>'+esc(heading)+'</h1><p class="page-body">'+esc(p.content?.body||'')+'</p></article>':'<p>Page unavailable.</p>';
 } else if(route.startsWith('portal/')) {
  const selected=route.split('/')[1], labels={director:'Director',manager:'Manager',broadcaster:'Broadcaster',reporter:'Reporter',news_anchor:'News Anchor'};
  if(!labels[selected]) content='<p>Unknown role. <a href="#portal">Return to portal</a></p>';
  else if(!session) content=`<section class="hero"><h1>${labels[selected]} sign in</h1><p>Use your approved staff account.</p></section><article><form id="login" data-role="${selected}"><label>Email<input type="email" name="email" required autocomplete="username"></label><label>Password<input type="password" name="password" required autocomplete="current-password"></label><button>Sign in</button></form><a href="#portal">Choose another role</a></article>`;
  else if(!roles().includes(selected)) content='<article><h1>Role not assigned</h1><p>Contact management for approval.</p><a href="#portal">Return to portal</a></article>';
  else content=`<section class="hero"><h1>${labels[selected]} workspace</h1><p>${esc(profile.full_name)}</p><a href="#portal">All staff tools</a></section>${selected==='broadcaster'?'<a class="action" href="#broadcast">Open broadcast control room</a>':selected==='reporter'?'<a class="action" href="#production/reporter">Open reporter desk</a>':selected==='news_anchor'?'<a class="action" href="#newsroom/anchor">Open anchor studio</a>':'<a class="action" href="#manage">Open management dashboard</a>'}`;
 } else if(route==='portal') {
  if(!session) content=`<section class="hero"><h1>Official portal</h1><p>Choose your staff role.</p></section><div class="cards">${[["director","Director"],["manager","Manager"],["broadcaster","Broadcaster"],["reporter","Reporter"],["news_anchor","News Anchor"]].map(([id,label])=>`<article><h2>${label}</h2><a class="action" href="#portal/${id}">Sign in</a></article>`).join("")}</div>`;
  else if(!profile || !profile.active) content='<article><h1>Staff access unavailable</h1><p>Contact your administrator.</p><button id="logout">Sign out</button></article>';
  else content=`<section class="hero"><div class="eyebrow">STAFF PORTAL</div><h1>${esc(profile.full_name)}</h1><p>Roles: ${esc(roles().join(', '))}</p><button id="logout">Sign out</button> <button id="logout-all" class="secondary-action" type="button">Sign out of all browsers</button></section>${management()?'<p><a class="action" href="#manage">Open management dashboard</a> <a class="action" href="#manage/staff">Manage staff</a> <a class="action" href="#manage/staff/new">Create staff account</a> <a class="action" href="#production/monitor">Live monitor</a> <a class="action" href="#output">Public station output</a></p>':''}<p><a class="action" href="#broadcast">Broadcast control room</a> <a class="action" href="#library">Permanent media library & uploads</a> <a class="action" href="#schedule">Programme schedule & rundown</a> ${(management()||roles().some(x=>['broadcaster','news_anchor','reporter'].includes(x)))?'<a class="action" href="#social">Social media desk</a>':''}</p><div class="cards">${roles().filter(x=>['director','manager','broadcaster','reporter','news_anchor'].includes(x)).map(x=>`<article><h2>${esc(x.replace('_',' '))}</h2><a class="action" href="#portal/${esc(x)}">Open role workspace</a></article>`).join('')}</div><div class="cards">${(management()?[]:[]).concat(roles().includes('broadcaster')?['Broadcaster studio','Quick Radio Studio','Quick TV Studio']:[],roles().includes('news_anchor')?['News anchor studio']:[],roles().includes('reporter')?['Reporter desk']:[]).map(x=>`<article><h2>${esc(x)}</h2>${x==='Broadcaster studio'?'<a class="action" href="#broadcast">Open broadcast monitor</a>':x==='Quick Radio Studio'?'<a class="action" href="#broadcast">Open broadcast monitor</a>':x==='Quick TV Studio'?'<a class="action" href="#broadcast">Open broadcast monitor</a>':x==='Reporter desk'?'<a class="action" href="#production/reporter">Open workspace</a>':`<a class="action" href="#newsroom/anchor">Open workspace</a>`}</article>`).join('')}</div><article><h2>Assigned stations</h2><p>${esc((profile.stations||[]).join(', '))}</p></article>`;
 } else content='<p>Page not found.</p>';
 root.innerHTML=header()+`<main>${message?`<p role="alert" class="notice">${esc(message)}</p>`:''}${content}</main><footer>The Prime Society · Radio · Television · Entertainment</footer>`;
 if((route==='manage' || (route.startsWith('manage/')&&!route.startsWith('manage/programmes'))) && management()) admin.bind(route);
 if((route==='manage/programmes' || route.startsWith('manage/programmes/')) && management()) schedule.bind(route.replace(/^manage\/programmes/, 'schedule'),true);
 if(route==='newsroom'||route.startsWith('newsroom/')) newsroom.bind(route);
 if(route==='library'||route.startsWith('library/')) library.bind(route);
 studio.bind(route);
 studioRoom.bind(route);
 production.bind(route);
 if(route==='social') social.bind();
 if(route==='output') output.bind();
 if(route==='schedule'||route.startsWith('schedule/')) schedule.bind(route,false);
  if(route==='page/programmes') schedule.bind('schedule',false);
 const navToggle=document.querySelector('#nav-toggle'),siteNav=document.querySelector('#site-nav');
 if(navToggle&&siteNav)navToggle.onclick=()=>{const open=siteNav.classList.toggle('site-nav-open');navToggle.setAttribute('aria-expanded',String(open));};
 const logoutAll=document.querySelector('#logout-all');
 if(logoutAll)logoutAll.onclick=async()=>{if(!db||!confirm('Sign out this account from all browsers and devices?'))return;logoutAll.disabled=true;const {error}=await db.auth.signOut({scope:'global'});if(error){message='Could not sign out all sessions: '+error.message;logoutAll.disabled=false;render();}else{session=null;profile=null;message='Signed out of all sessions.';render();}};
 const form=document.querySelector('#login');
 if(form) form.onsubmit=async e=>{e.preventDefault(); if(!db){message='Supabase configuration is missing.';render();return;} const data=new FormData(form); const {error}=await db.auth.signInWithPassword({email:data.get('email'),password:data.get('password')}); if(error){message=error.message;render();} else {message=''; await loadSession();render();}};
  const contactForm=document.querySelector('#contact-form');
  if(contactForm)contactForm.onsubmit=async e=>{e.preventDefault();const status=document.querySelector('#contact-status'),button=contactForm.querySelector('button');if(!db){if(status)status.textContent='Contact service is unavailable.';return;}const d=new FormData(contactForm);button.disabled=true;if(status)status.textContent='Sending your message…';const {error}=await db.from('contact_messages').insert({name:String(d.get('name')).trim(),email:String(d.get('email')).trim(),subject:String(d.get('subject')).trim(),message:String(d.get('message')).trim()});if(error){if(status)status.textContent='Your message could not be sent. Your text is still here; please try again.';}else{contactForm.reset();if(status)status.textContent='Thank you. Your message has been sent to The Prime Society.';}button.disabled=false;};
 if(route.startsWith('station/')) {const id=route.split('/')[1];if(stations.some(s=>s.station===id)&&db)mountPublicPlayer(id);}
}
async function loadSession(){if(!db)return;const {data}=await db.auth.getSession();session=data.session;profile=null;if(session){const {data:p,error}=await db.from('profiles').select('id,full_name,role,additional_roles,stations,active').eq('id',session.user.id).maybeSingle();if(error)message='Could not load staff profile.';else profile=p;}}
window.addEventListener('hashchange',()=>{route=location.hash.slice(1)||'home';if(route==='page/news')publicNewsLoaded=false;if(route==='page/presenters')publicPresentersLoaded=false;message='';render();});
render();
if(db){await loadSession();const {data,error}=await db.from('station_settings').select('*');if(!error && data)settings=data;const pages=await db.from('website_pages').select('slug,title,content').eq('published',true).order('title');publicPages=pages.data||[];render();db.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){stopPublicPlayer();production.stop();studioRoom.stop();studio.stop();session=null;profile=null;render();}else if(event==='SIGNED_IN'){setTimeout(async()=>{await loadSession();render();},0);}});}
