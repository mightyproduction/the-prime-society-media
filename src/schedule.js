export function createSchedule({getDb,getProfile,esc,refresh,getStations}){
 const ids=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 let rows=[],loaded=false,loading=false,notice='',owner='',editing=null;
 const p=()=>getProfile(),roles=()=>p()?.active?[p().role,...(p().additional_roles||[])]:[];
 const management=()=>roles().some(x=>['director','manager'].includes(x));
 const allowed=()=>true;
 const assigned=id=>management()||(p()?.stations||[]).includes(id);
 const stationName=id=>getStations().find(x=>x.station===id)?.station_name||id;
 const msg=()=>notice?'<p class="notice" role="status">'+esc(notice)+'</p>':'';
 const localTime=value=>{if(!value)return '';const d=new Date(value);const z=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate())+'T'+z(d.getHours())+':'+z(d.getMinutes());};
 const nice=value=>value?new Date(value).toLocaleString():'Not set';
 function view(route,managementArea=false){
  if(!allowed())return '<h1>Access denied</h1><a href="#portal">Staff portal</a>';
  const parts=route.split('/'),id=parts[2],row=id?rows.find(x=>x.id===id):null;
  let out='<p><a href="#portal">Staff portal</a> · <a href="#schedule">Programme schedule</a></p>'+msg();
  if(managementArea&&management()&&(parts[1]==='new'||parts[1]==='edit')){
   const x=parts[1]==='edit'?row:null;
   if(parts[1]==='edit'&&!x)return out+'<p>Programme not found. '+ '<a href="#schedule">Return to schedule</a></p>';
   return out+'<h1>'+(x?'Edit programme':'Add programme')+'</h1><article><form id="programme-form"><label>Station<select name="station">'+ids.map(s=>'<option value="'+s+'" '+((x?.station||ids[0])===s?'selected':'')+'>'+esc(stationName(s))+'</option>').join('')+'</select></label><label>Programme title<input name="title" required maxlength="120" value="'+esc(x?.title||'')+'"></label><label>Presenter / anchor<input name="presenter" maxlength="100" value="'+esc(x?.presenter||'')+'"></label><label>Programme description<textarea name="description" rows="3" maxlength="1000">'+esc(x?.description||'')+'</textarea></label><label>Start date and time<input name="starts_at" type="datetime-local" required value="'+localTime(x?.starts_at)+'"></label><label>End date and time<input name="ends_at" type="datetime-local" required value="'+localTime(x?.ends_at)+'"></label><label>Broadcast rundown (one segment per line)<textarea name="rundown" rows="8" placeholder="Opening jingle&#10;Headlines&#10;Main interview&#10;Listener feedback&#10;Closing">'+esc(Array.isArray(x?.rundown)?x.rundown.join('\n'):'')+'</textarea></label><label><input class="check" type="checkbox" name="published" '+(x?.published?'checked':'')+'> Publish this schedule entry to assigned station staff</label><button>'+(x?'Save changes':'Create programme')+'</button></form></article>';
  }
  if(!loaded)return out+'<h1>Programme schedule & rundown</h1><p>Loading station schedules…</p>';
  const visible=rows.filter(x=>managementArea?(management()&&assigned(x.station)):x.published).sort((a,b)=>new Date(a.starts_at)-new Date(b.starts_at));
  const cards=visible.map(x=>'<article><div class="eyebrow">'+esc(stationName(x.station))+' · '+(x.published?'PUBLISHED':'DRAFT')+'</div><h2>'+esc(x.title)+'</h2><p><strong>'+esc(x.presenter||'Presenter to be announced')+'</strong></p><p>'+esc(nice(x.starts_at))+' – '+esc(nice(x.ends_at))+'</p><p>'+esc(x.description||'')+'</p><h3>Broadcast rundown</h3>'+(Array.isArray(x.rundown)&&x.rundown.length?'<ol>'+x.rundown.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ol>':'<p>Rundown not added yet.</p>')+(managementArea&&management()?'<p><a class="action" href="#manage/programmes/edit/'+encodeURIComponent(x.id)+'">Edit</a> <button class="programme-delete" data-id="'+esc(x.id)+'">Delete</button></p>':'')+'</article>').join('');
  return out+'<h1>Programme schedule & rundown</h1><p>Public programme guide for Mega Prime Radio, Midul Pes Radio and Mega Prime TV. Published programmes and their broadcast rundowns appear here.</p>'+(managementArea&&management()?'<p><a class="action" href="#manage/programmes/new">Add programme / rundown</a></p>':'')+(cards||'<article><p>No published programmes are currently scheduled for your stations.</p></article>');
 }
 async function load(){
  const db=getDb(),who=p()?.id||'public';
  if(!db)return;
  if(loading)return;loading=true;owner=who;
  const {data,error}=await db.from('station_programmes').select('*').order('starts_at',{ascending:true});
  loading=false;if(owner!==who)return;
  rows=data||[];loaded=true;notice=error?(error.message||'Could not load the programme schedule.'):'';
  refresh();
 }
 function bind(route,managementArea=false){
  if(!allowed()&&managementArea){loaded=false;return;}
  if(!loaded&&!loading){load();return;}
  if(!managementArea||!management())return;
  const form=document.querySelector('#programme-form');
  if(form)form.onsubmit=async e=>{
   e.preventDefault();if(!management())return;
   const d=new FormData(form),start=new Date(d.get('starts_at')),end=new Date(d.get('ends_at'));
   if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start){notice='The end time must be later than the start time.';refresh();return;}
   const old=route.split('/')[2],current=old?rows.find(x=>x.id===old):null;
   const payload={station:d.get('station'),title:String(d.get('title')).trim(),presenter:String(d.get('presenter')||'').trim()||null,description:String(d.get('description')||'').trim(),starts_at:start.toISOString(),ends_at:end.toISOString(),rundown:String(d.get('rundown')||'').split('\n').map(x=>x.trim()).filter(Boolean),published:d.has('published'),created_by:current?.created_by||p().id,updated_at:new Date().toISOString()};
   if(!payload.title){notice='Programme title is required.';refresh();return;}
   const b=form.querySelector('button');b.disabled=true;
   const result=current?await getDb().from('station_programmes').update(payload).eq('id',current.id):await getDb().from('station_programmes').insert(payload);
   if(result.error)notice=result.error.message;else{notice='Programme and rundown saved.';loaded=false;location.hash='schedule';}
   refresh();
  };
  document.querySelectorAll('.programme-delete').forEach(b=>b.onclick=async()=>{
   if(!management()||!confirm('Delete this programme and its rundown?'))return;
   b.disabled=true;const {error}=await getDb().from('station_programmes').delete().eq('id',b.dataset.id);
   notice=error?error.message:'Programme deleted.';loaded=false;refresh();
  });
 }
 return {view,bind};
}
