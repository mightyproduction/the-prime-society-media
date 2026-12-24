import { createStaff } from './staff.js';
export function createManagement({getDb,getProfile,esc,refresh,getSettings,reloadSettings}) {
 let pages=[], loaded=false, notice='', busy=false, news=[],newsLoaded=false,newsBusy=false,messages=[],messagesLoaded=false,messagesBusy=false;
 const stations=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 const staff=createStaff({getDb,getProfile,esc,refresh});
 const allowed=()=>{const p=getProfile();return p?.active && ['director','manager'].includes(p.role)};
 const msg=()=>notice?'<p role="status" class="notice">'+esc(notice)+'</p>':'';
 const field=(label,name,value='',type='text')=>'<label>'+esc(label)+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'"></label>';
 const area=(label,name,value='')=>'<label>'+esc(label)+'<textarea name="'+name+'" rows="5">'+esc(value)+'</textarea></label>';
 const link=(path,label)=>'<a class="action" href="#'+path+'">'+esc(label)+'</a>';
 function view(route){
  if(!allowed())return '<p>Access denied.</p>';
  const part=route.split('/'); let body='';
  if(part[1]==='staff') body=staff.view(part);
  else if(part.length===1) body='<section class="management-welcome"><div class="eyebrow">THE PRIME SOCIETY · CONTROL CENTRE</div><h1>Management dashboard</h1><p>One clear place to manage your people, stations, broadcasts and public website.</p></section><div class="management-section"><h2>People & access</h2><p>Manage the team and their station permissions.</p><div class="management-grid"><article class="management-card"><span class="management-icon">01</span><h3>Staff accounts</h3><p>Create broadcaster, reporter and anchor accounts. Update roles and access.</p>'+link('manage/staff','Manage staff')+'</article></div></div><div class="management-section"><h2>Stations & broadcasting</h2><p>Control station identity, programmes and live output.</p><div class="management-grid"><article class="management-card"><span class="management-icon">02</span><h3>Station settings</h3><p>Edit station names, slogans and logos.</p>'+link('manage/stations','Manage stations')+'</article><article class="management-card"><span class="management-icon">03</span><h3>Broadcast control room</h3><p>Open the simple station controls, microphones, cameras, music and playlists.</p>'+link('broadcast','Open broadcast room')+'</article><article class="management-card"><span class="management-icon">04</span><h3>Live output oversight</h3><p>Monitor public station output and start or stop a station.</p>'+link('output','Open live controls')+'</article><article class="management-card"><span class="management-icon">04</span><h3>Programme schedule</h3><p>Build and update station programmes and rundowns.</p>'+link('manage/programmes','Manage programmes')+'</article></div></div><div class="management-section"><h2>Website & audience</h2><p>Keep public information current and respond to visitors.</p><div class="management-grid"><article class="management-card"><span class="management-icon">05</span><h3>Website pages</h3><p>Edit homepage and public page content.</p>'+link('manage/pages','Edit website pages')+'</article><article class="management-card"><span class="management-icon">06</span><h3>Newsroom review</h3><p>Review submitted reports and publish news.</p>'+link('manage/news','Review newsroom')+'</article><article class="management-card"><span class="management-icon">07</span><h3>Contact inbox</h3><p>Read and organise messages from visitors.</p>'+link('manage/messages','Open inbox')+'</article></div></div><p class="management-footnote">Management access is restricted to the Director and Manager.</p>';
  else if(part[1]==='stations'){
   const id=part[2];
   if(!id) body='<h1>Station settings</h1>'+stations.map(x=>{const s=getSettings().find(v=>v.station===x);return '<article><h2>'+esc(s?.station_name||x)+'</h2>'+link('manage/stations/'+x,'Edit station')+'</article>';}).join('');
   else {const s=getSettings().find(v=>v.station===id);body=s&&stations.includes(id)?'<h1>Edit station</h1><form id="station-edit">'+field('Station name','station_name',s.station_name)+area('Slogan / description','description',s.description)+field('Logo URL','logo_url',s.logo_url,'url')+'<p>Live status is controlled by the live studio and is not manually editable here.</p><button>Save station</button></form>':'<p>Station not found.</p>';}
  } else if(part[1]==='news'){
   if(!newsLoaded)body='<h1>Newsroom review</h1><p>Loading incoming reports and articles…</p>';
   else body='<h1>Newsroom review</h1>'+news.map(n=>'<article><h2>'+esc(n.title)+'</h2><p>'+esc(n.published?'Published':'Awaiting review')+' · '+esc(new Date(n.created_at).toLocaleString())+'</p><p>'+esc(n.summary||'')+'</p>'+link('newsroom/anchor/'+n.id,'Review / edit article')+'</article>').join('')+'<p>Only management can publish articles publicly.</p>';
  } else if(part[1]==='messages'){
   if(!messagesLoaded)body='<h1>Contact inbox</h1><p>Loading visitor messages…</p>';
   else body='<h1>Contact inbox</h1>'+(messages.length?messages.map(m=>'<article><h2>'+esc(m.subject)+'</h2><p><strong>'+esc(m.name)+'</strong> · '+esc(m.email)+' · '+esc(new Date(m.created_at).toLocaleString())+'</p><p style="white-space:pre-wrap">'+esc(m.message)+'</p><label>Status<select class="contact-status" data-id="'+esc(m.id)+'"><option value="new" '+(m.status==='new'?'selected':'')+'>New</option><option value="read" '+(m.status==='read'?'selected':'')+'>Read</option><option value="replied" '+(m.status==='replied'?'selected':'')+'>Replied</option><option value="archived" '+(m.status==='archived'?'selected':'')+'>Archived</option></select></label></article>').join(''):'<article><p>No visitor messages yet.</p></article>');
  } else if(part[1]==='pages'){
   if(!loaded)body='<h1>Website pages</h1><p>Loading pages…</p>';
   else if(!part[2])body='<h1>Website pages</h1>'+link('manage/pages/new','Create page')+pages.map(p=>'<article><h2>'+esc(p.title)+'</h2><p>'+esc(p.slug)+(p.published?' · Published':' · Draft')+'</p>'+link('manage/pages/'+encodeURIComponent(p.id),'Edit page')+'</article>').join('');
   else {const p=part[2]==='new'?{slug:'',title:'',content:{body:''},published:false}:pages.find(x=>x.id===decodeURIComponent(part[2]));body=p?'<h1>Edit website page</h1><form id="page-edit">'+field('Page slug','slug',p.slug)+field('Title','title',p.title)+field('Page heading','heading',p.content?.heading||p.title)+area('Page text','body',p.content?.body||'')+'<label><input class="check" type="checkbox" name="published" '+(p.published?'checked':'')+'> Published</label><button>Save page</button></form>':'<p>Page not found.</p>';}
  } else body='<p>Workspace not found.</p>';
  return '<p><a href="#portal">Staff portal</a> · <a href="#manage">Management</a></p>'+msg()+body;
 }
 function bind(route){
  if(!allowed())return;
  const db=getDb(), part=route.split('/');
  if(part[1]==='staff'){staff.bind(part);return;}
  if(part[1]==='pages'&&!loaded&&!busy){busy=true;db.from('website_pages').select('*').order('title').then(({data,error})=>{busy=false;loaded=true;pages=data||[];notice=error?error.message:'';refresh();});}
  if(part[1]==='news'&&!newsLoaded&&!newsBusy){newsBusy=true;db.from('news_articles').select('*').order('created_at',{ascending:false}).then(({data,error})=>{newsBusy=false;newsLoaded=true;news=data||[];notice=error?error.message:'';refresh();});}
  if(part[1]==='messages'&&!messagesLoaded&&!messagesBusy){messagesBusy=true;db.from('contact_messages').select('*').order('created_at',{ascending:false}).then(({data,error})=>{messagesBusy=false;messagesLoaded=true;messages=data||[];notice=error?error.message:'';refresh();});}
  document.querySelectorAll('.contact-status').forEach(el=>el.onchange=async()=>{const {error}=await db.from('contact_messages').update({status:el.value}).eq('id',el.dataset.id);if(error){notice=error.message;refresh();}else{notice='Message status updated.';messagesLoaded=false;refresh();}});
  const sf=document.querySelector('#station-edit');
  if(sf)sf.onsubmit=async e=>{e.preventDefault();if(!allowed())return;const d=new FormData(sf);const b=sf.querySelector('button');b.disabled=true;const {error}=await db.from('station_settings').update({station_name:d.get('station_name'),description:d.get('description'),logo_url:d.get('logo_url')||null,updated_at:new Date().toISOString()}).eq('station',part[2]);notice=error?error.message:'Station settings saved.';if(!error)await reloadSettings();refresh();};
  const pf=document.querySelector('#page-edit');
  if(pf)pf.onsubmit=async e=>{e.preventDefault();if(!allowed())return;const d=new FormData(pf),slug=String(d.get('slug')).trim();if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)){notice='Use lowercase letters, numbers and hyphens for the slug.';refresh();return;}const old=pages.find(x=>x.id===decodeURIComponent(part[2]));const payload={slug,title:d.get('title'),content:{...(old?.content||{}),heading:String(d.get('heading')||'').trim(),body:d.get('body')},published:d.has('published'),updated_by:getProfile()?.id||null,updated_at:new Date().toISOString()};const b=pf.querySelector('button');b.disabled=true;const result=part[2]==='new'?await db.from('website_pages').insert(payload):await db.from('website_pages').update(payload).eq('id',old?.id);notice=result.error?result.error.message:'Page saved.';if(!result.error){loaded=false;location.hash='manage/pages';}refresh();};
 }
 return {view,bind};
}
