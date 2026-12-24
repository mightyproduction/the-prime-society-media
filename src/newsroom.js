export function createNewsroom({getDb,getProfile,esc,refresh,getStations}){
 const ids=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 let rows=[],loaded=false,loading=false,notice='',lastUser=null,programmes=[],programmesLoaded=false;
 const roles=()=>{const p=getProfile();return p?.active?[p.role,...(p.additional_roles||[])]:[]};
 const manage=()=>roles().some(x=>['director','manager'].includes(x));
 const allowed=mode=>manage()||roles().includes(mode==='anchor'?'news_anchor':'reporter');
 const stationName=id=>getStations().find(s=>s.station===id)?.station_name||id;
 const link=(path,label)=>'<a class="action" href="#'+path+'">'+esc(label)+'</a>';
 const msg=()=>notice?'<p class="notice" role="status">'+esc(notice)+'</p>':'';
 const stations=()=>ids.filter(x=>manage()||(getProfile()?.stations||[]).includes(x));
 function view(route){
  const [,mode,id]=route.split('/');
  if(!['anchor','reporter'].includes(mode)||!allowed(mode))return '<h1>Access denied</h1><p><a href="#portal">Staff portal</a></p>';
  const title=mode==='anchor'?'News Anchor Studio':'Reporter Desk';
  let out='<p><a href="#portal">Staff portal</a></p>'+msg()+'<h1>'+title+'</h1>'+(mode==='anchor'?'<article><h2>Live anchor monitor</h2><p>Open your assigned station monitor to connect the microphone and switch the station ON AIR or OFF AIR. The same red/green control is used by broadcasters.</p>'+stations().filter(x=>x!=='mega_prime_tv').map(x=>'<p><strong>'+esc(stationName(x))+'</strong><br><a class="action" href="#production/radio/'+x+'">Open live radio monitor</a></p>').join('')+'</article><article><h2>Published station programme schedule</h2><p><a class="action" href="#schedule">Open full programme guide</a></p>'+(programmesLoaded?programmes.filter(x=>stations().includes(x.station)).slice(0,8).map(x=>'<p><strong>'+esc(stationName(x.station))+' · '+esc(x.title)+'</strong><br>'+esc(new Date(x.starts_at).toLocaleString())+' · '+esc(x.presenter||'Presenter TBA')+'</p>').join(''):'<p>Loading assigned station programmes…</p>')+'</article>':'');
  if(!loaded)return out+'<p>Loading reports…</p>';
  if(!id)return out+link('newsroom/'+mode+'/new',mode==='anchor'?'New bulletin draft':'Submit a report')+
   '<h2>'+(mode==='anchor'?'Incoming reports and bulletins':'My reports')+'</h2>'+
   rows.filter(x=>mode==='anchor'||x.author_id===getProfile()?.id).map(x=>'<article><h3>'+esc(x.title||'Untitled report')+'</h3><p>'+esc(x.published?'Published':'Draft')+' · '+esc(new Date(x.created_at).toLocaleString())+'</p>'+link('newsroom/'+mode+'/'+x.id,'Open')+'</article>').join('');
  const item=id==='new'?null:rows.find(x=>x.id===id);
  if(id!=='new'&&!item)return out+'<p>Report not found.</p>';
  if(item&&item.author_id!==getProfile()?.id&&!manage()&&mode!=='anchor')return out+'<article><h2>'+esc(item.title)+'</h2><p>'+esc(item.summary)+'</p><p style="white-space:pre-wrap">'+esc(item.body)+'</p></article>';
  return out+'<form id="news-edit"><label>Title<input name="title" required value="'+esc(item?.title||'')+'"></label><label>Summary<textarea name="summary" rows="3">'+esc(item?.summary||'')+'</textarea></label><label>Report / script<textarea name="body" rows="12">'+esc(item?.body||'')+'</textarea></label><label>Image URL (optional)<input type="url" name="image_url" value="'+esc(item?.image_url||'')+'"></label><p>Save unfinished work as a draft. Only management can publish.</p>'+(manage()?'<label><input class="check" type="checkbox" name="published" '+(item?.published?'checked':'')+'> Publish this article publicly</label>':'')+'<button>'+(manage()?'Save / publish':'Save draft')+'</button></form>';
 }
 function bind(route){
  const p=getProfile(),[,mode,id]=route.split('/'),db=getDb();
  if(!db||!allowed(mode))return;
  if(lastUser!==p.id){lastUser=p.id;loaded=false;rows=[];notice='';}
  if(mode==='anchor'&&!programmesLoaded){db.from('station_programmes').select('id,station,title,presenter,starts_at,ends_at,rundown').eq('published',true).gte('ends_at',new Date().toISOString()).order('starts_at').limit(30).then(({data})=>{programmes=data||[];programmesLoaded=true;refresh();});}
  if(!loaded&&!loading){loading=true;db.from('news_articles').select('*').order('created_at',{ascending:false}).then(({data,error})=>{loading=false;loaded=true;rows=data||[];notice=error?error.message:'';refresh();});}
  const f=document.querySelector('#news-edit');if(!f)return;
  f.onsubmit=async e=>{e.preventDefault();if(!allowed(mode))return;const d=new FormData(f),item=rows.find(x=>x.id===id);if(id!=='new'&&!item)return;
   const payload={title:String(d.get('title')).trim(),summary:d.get('summary'),body:d.get('body'),image_url:d.get('image_url')||null,published:manage()?d.has('published'):false,updated_at:new Date().toISOString()};
   if(!payload.title){notice='Enter a title.';refresh();return;}
   f.querySelector('button').disabled=true;
   let result=id==='new'?await db.from('news_articles').insert({...payload,author_id:p.id}):await db.from('news_articles').update(payload).eq('id',id);
   notice=result.error?result.error.message:(payload.published?'Article published.':'Draft saved.');if(!result.error){loaded=false;location.hash='newsroom/'+mode;}refresh();
  };
 }
 return {view,bind};
}
