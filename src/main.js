import { createStudioRoom } from './studio-room.js';
import { createProduction } from './production.js';
import { createOutput } from './output.js';
import { createStudio } from './studio.js';
import { createLibrary } from './library.js';
import { createNewsroom } from './newsroom.js';
import { createManagement } from './management.js';
import './management.css';
import { createClient } from '@supabase/supabase-js';
import './style.css';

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
const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const roles = () => profile ? [profile.role, ...(profile.additional_roles || [])] : [];
const management = () => profile?.active && ['director','manager'].includes(profile.role);
function go(path) { if(location.hash.slice(1) === path) { route=path; render(); } else location.hash=path; }
function header() { return `<header><a class="brand" href="#home"><span class="mark">P</span><span>The Prime Society<small>RADIO · TELEVISION · ENTERTAINMENT</small></span></a><nav><a href="#home">Home</a><a href="#stations">Stations</a><a href="#portal">Staff portal</a>${publicPages.map(p=>`<a href="#page/${esc(p.slug)}">${esc(p.title)}</a>`).join('')}</nav></header>`; }
function stationCards() { return `<div class="cards">${stations.map(s=>{const v=settings.find(x=>x.station===s.station)||s;return `<article><div class="eyebrow">${s.station==='mega_prime_tv'?'TELEVISION':'RADIO'}</div><h2>${esc(v.station_name)}</h2><p>${esc(v.description)}</p><a class="action" href="#station/${s.station}">Open station</a></article>`}).join('')}</div>`; }
const admin = createManagement({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getSettings:()=>settings,reloadSettings:async()=>{if(db){const r=await db.from('station_settings').select('*');if(!r.error)settings=r.data||[];}}});
const newsroom=createNewsroom({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getStations:()=>settings.length?settings:stations});
const library=createLibrary({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getStations:()=>settings.length?settings:stations});
const studio=createStudio({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getStations:()=>settings.length?settings:stations});
const studioRoom=createStudioRoom({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getStations:()=>settings.length?settings:stations});
const production=createProduction({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getStations:()=>settings.length?settings:stations});
const output=createOutput({getDb:()=>db,getProfile:()=>profile,esc,refresh:()=>render(),getStations:()=>settings.length?settings:stations});
let publicPages=[];
function render() {
 let content='';
 if(route==='home' || route==='stations') content=`<section class="hero"><div class="eyebrow">THE PRIME SOCIETY</div><h1>${route==='home'?'Radio. Television. Entertainment.':'Our stations'}</h1><p>Explore our radio and television stations.</p></section>${stationCards()}`;
 else if(route.startsWith('station/')) {
  const id=route.split('/')[1], s=settings.find(x=>x.station===id)||stations.find(x=>x.station===id);
  content=s?`<section class="hero"><div class="eyebrow">STATION</div><h1>${esc(s.station_name)}</h1><p>${esc(s.description)}</p></section><article><h2>Listen / Watch</h2><p id="stream-status">Checking station transmission…</p><div id="player"></div></article>`:'<p>Station not found.</p>';
 } else if(route==='manage' || route.startsWith('manage/')) {
  content=management()?admin.view(route):'<article><h1>Access denied</h1><a href="#portal">Staff portal</a></article>';
 } else if(route==='output') {
  content=output.view();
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
  const p=publicPages.find(x=>x.slug===route.slice(5));content=p?`<article><h1>${esc(p.title)}</h1><p class="page-body">${esc(p.content?.body)}</p></article>`:'<p>Page unavailable.</p>';
 } else if(route==='portal') {
  if(!session) content=`<section class="hero"><h1>Staff portal</h1><p>Sign in with your staff account.</p></section><article><form id="login"><label>Email<input type="email" name="email" required autocomplete="username"></label><label>Password<input type="password" name="password" required autocomplete="current-password"></label><button>Sign in</button></form></article>`;
  else if(!profile || !profile.active) content='<article><h1>Staff access unavailable</h1><p>Contact your administrator.</p><button id="logout">Sign out</button></article>';
  else content=`<section class="hero"><div class="eyebrow">STAFF PORTAL</div><h1>${esc(profile.full_name)}</h1><p>Roles: ${esc(roles().join(', '))}</p><button id="logout">Sign out</button></section>${management()?'<p><a class="action" href="#manage">Open management dashboard</a> <a class="action" href="#production/monitor">Live monitor</a> <a class="action" href="#output">Public station output</a></p>':''}<p><a class="action" href="#library">Station media library</a></p><div class="cards">${(management()?[]:[]).concat(roles().includes('broadcaster')?['Broadcaster studio','Quick Radio Studio','Quick TV Studio']:[],roles().includes('news_anchor')?['News anchor studio']:[],roles().includes('reporter')?['Reporter desk']:[]).map(x=>`<article><h2>${esc(x)}</h2>${x==='Broadcaster studio'?'<a class="action" href="#studio">Open studio</a>':x==='Quick Radio Studio'?'<a class="action" href="#production/radio">Open radio mixer</a>':x==='Quick TV Studio'?'<a class="action" href="#production/tv">Open TV studio</a>':x==='Reporter desk'?'<a class="action" href="#production/reporter">Open workspace</a>':`<a class="action" href="#newsroom/anchor">Open workspace</a>`}</article>`).join('')}</div><article><h2>Assigned stations</h2><p>${esc((profile.stations||[]).join(', '))}</p></article>`;
 } else content='<p>Page not found.</p>';
 root.innerHTML=header()+`<main>${message?`<p role="alert" class="notice">${esc(message)}</p>`:''}${content}</main><footer>The Prime Society · Radio · Television · Entertainment</footer>`;
 if((route==='manage' || route.startsWith('manage/')) && management()) admin.bind(route);
 if(route==='newsroom'||route.startsWith('newsroom/')) newsroom.bind(route);
 if(route==='library'||route.startsWith('library/')) library.bind(route);
 studio.bind(route);
 studioRoom.bind(route);
 production.bind(route);
 if(route==='output') output.bind();
 const form=document.querySelector('#login');
 if(form) form.onsubmit=async e=>{e.preventDefault(); if(!db){message='Supabase configuration is missing.';render();return;} const data=new FormData(form); const {error}=await db.auth.signInWithPassword({email:data.get('email'),password:data.get('password')}); if(error){message=error.message;render();} else {message=''; await loadSession();render();}};
 const logout=document.querySelector('#logout'); if(logout) logout.onclick=async()=>{if(db) await db.auth.signOut(); session=null;profile=null;message='';render();};
 if(route.startsWith('station/')) {const id=route.split('/')[1],s=settings.find(x=>x.station===id);if(s&&db){db.from('station_transmissions').select('status,stream_url').eq('station',id).eq('status','on_air').maybeSingle().then(({data,error})=>{if(route!=='station/'+id)return;const status=document.querySelector('#stream-status'),holder=document.querySelector('#player');if(!status||!holder)return;if(error){status.textContent='Transmission status unavailable. Apply the station transmission migration.';return;}if(!data){status.textContent='OFF AIR';return;}const src=data.stream_url||s.stream_url;if(!src){status.textContent='ON AIR status is set, but no playable stream URL is configured.';return;}try{const u=new URL(src);if(!['https:','http:'].includes(u.protocol))throw new Error();const media=document.createElement(id==='mega_prime_tv'?'video':'audio');media.controls=true;media.autoplay=false;media.src=u.href;if(id==='mega_prime_tv')media.playsInline=true;holder.replaceChildren(media);status.textContent='ON AIR · Press play to listen or watch.';}catch{status.textContent='ON AIR, but the configured stream URL is invalid.';}});}}
}
async function loadSession(){if(!db)return;const {data}=await db.auth.getSession();session=data.session;profile=null;if(session){const {data:p,error}=await db.from('profiles').select('id,full_name,role,additional_roles,stations,active').eq('id',session.user.id).maybeSingle();if(error)message='Could not load staff profile.';else profile=p;}}
window.addEventListener('hashchange',()=>{route=location.hash.slice(1)||'home';message='';render();});
render();
if(db){await loadSession();const {data,error}=await db.from('station_settings').select('*');if(!error && data)settings=data;const pages=await db.from('website_pages').select('slug,title,content').eq('published',true).order('title');publicPages=pages.data||[];render();db.auth.onAuthStateChange((event)=>{if(event==='SIGNED_OUT'){session=null;profile=null;render();}else if(event==='SIGNED_IN'){setTimeout(async()=>{await loadSession();render();},0);}});}
