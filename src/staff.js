export function createStaff({getDb,getProfile,esc,refresh}) {
 const stations=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 const roles=['broadcaster','reporter','news_anchor'];
 let rows=[],loaded=false,loading=false,notice='';
 const allowed=()=>getProfile()?.active && ['director','manager'].includes(getProfile()?.role);
 const link=(path,label)=>'<a class="action" href="#'+path+'">'+esc(label)+'</a>';
 const area=(label,name,value='')=>'<label>'+esc(label)+'<textarea name="'+name+'" rows="4">'+esc(value)+'</textarea></label>';
 const field=(label,name,value='',type='text',required=false)=>'<label>'+esc(label)+'<input type="'+type+'" name="'+name+'" value="'+esc(value)+'" '+(required?'required':'')+(type==='password'?' minlength="12" maxlength="128" autocomplete="new-password"':'')+'></label>';
 const checks=(label,name,values,selected)=>'<fieldset><legend>'+esc(label)+'</legend>'+values.map(v=>'<label><input class="check" type="checkbox" name="'+name+'" value="'+v+'" '+(selected.includes(v)?'checked':'')+'> '+esc(v.replaceAll('_',' '))+'</label>').join('')+'</fieldset>';
 function view(part){
  if(!allowed())return '<p>Access denied.</p>';
  let out=notice?'<p role="status" class="notice">'+esc(notice)+'</p>':'';
  if(!loaded)return out+'<h1>Staff</h1><p>Loading staff…</p>';
  if(!part[2]){
   const leaders=rows.filter(p=>['director','manager'].includes(p.role));
   const team=rows.filter(p=>!['director','manager'].includes(p.role));
   const card=p=>'<article class="team-card"><div class="team-card-top"><div class="team-avatar">'+esc((p.full_name||'?').trim().split(/\\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase())+'</div><span class="team-status '+(p.active?'is-active':'is-inactive')+'">'+(p.active?'Active':'Inactive')+'</span></div><h3>'+esc(p.full_name)+'</h3><p class="team-role">'+esc(p.role.replaceAll('_',' '))+'</p><div class="team-tags">'+(p.additional_roles||[]).map(r=>'<span>'+esc(r.replaceAll('_',' '))+'</span>').join('')+'</div><p class="team-stations">'+(p.stations||[]).map(s=>esc(s.replaceAll('_',' '))).join(' · ')+'</p>'+link('manage/staff/'+p.id,'View profile & edit')+'</article>';
   return out+'<section class="team-heading"><div><div class="eyebrow">THE PRIME SOCIETY · PEOPLE</div><h1>Management team</h1><p>Leadership, presenters and newsroom staff — organised in one directory.</p></div>'+link('manage/staff/new','+ Add team member')+'</section><div class="team-summary"><div><strong>'+rows.length+'</strong><span>Total team members</span></div><div><strong>'+rows.filter(p=>p.active).length+'</strong><span>Active accounts</span></div><div><strong>'+leaders.length+'</strong><span>Leadership</span></div><div><strong>'+team.length+'</strong><span>Staff members</span></div></div><label class="team-search-label">Find a team member<input id="team-search" type="search" placeholder="Search by name, role or station…"></label><section class="team-section"><div class="team-section-head"><div><h2>Leadership</h2><p>Director and Manager</p></div><span>'+leaders.length+' people</span></div><div class="team-grid">'+(leaders.length?leaders.map(card).join(''):'<article class="team-empty">Leadership profiles will appear here.</article>')+'</div></section><section class="team-section"><div class="team-section-head"><div><h2>Broadcast & newsroom team</h2><p>Broadcasters, reporters and news anchors</p></div><span>'+team.length+' people</span></div><div class="team-grid">'+(team.length?team.map(card).join(''):'<article class="team-empty">No staff accounts yet. Use “Add team member” to create one.</article>')+'</div></section>';
  }
  const isNew=part[2]==='new',p=isNew?{role:'broadcaster',active:true,stations:[],additional_roles:[]}:rows.find(x=>x.id===part[2]);
  if(!p)return out+'<p>Staff account not found.</p>';
  const leader=['director','manager'].includes(p.role);
  const protectedLeader=leader && getProfile().role!=='director';
  if(protectedLeader)return out+'<h1>'+esc(p.full_name)+'</h1><p>Leadership account · '+esc(p.role)+'</p><p>Only the director can edit leadership assignments.</p>';
  return out+'<h1>'+(isNew?'Create staff account':'Edit staff account')+'</h1><form id="staff-edit">'+field('Full name','full_name',p.full_name,'text',true)+(isNew?field('Email','email','','email',true)+field('Temporary password (at least 12 characters)','password','','password',true)+'<label>Primary role<select name="role">'+roles.map(v=>'<option value="'+v+'">'+esc(v.replaceAll('_',' '))+'</option>').join('')+'</select></label>'+checks('Additional roles (optional)','additional_roles',roles,[]):'<p>Primary role: '+esc(p.role)+'</p>')+
  (!isNew?checks('Additional roles','additional_roles',roles.filter(v=>v!==p.role),p.additional_roles||[]):'')+
  checks('Station access','stations',stations,p.stations||[])+field('Public profile photo URL (optional)','photo_url',p.photo_url||'','url')+area('Public biography (optional)','biography',p.biography||'')+
  (!isNew&&!leader?'<label><input class="check" type="checkbox" name="active" '+(p.active?'checked':'')+'> Active account</label>':'')+'<button>Save account</button></form>';
 }
 function bind(part){
  if(!allowed())return;
  const db=getDb();
  if(!loaded&&!loading){loading=true;db.from('profiles').select('id,full_name,role,additional_roles,stations,active,photo_url,biography').order('full_name').then(({data,error})=>{loading=false;loaded=true;rows=data||[];notice=error?error.message:'';refresh();});}
  const search=document.querySelector('#team-search');
  if(search)search.oninput=()=>{const q=search.value.trim().toLowerCase();document.querySelectorAll('.team-card').forEach(card=>{card.hidden=!card.textContent.toLowerCase().includes(q);});document.querySelectorAll('.team-section').forEach(section=>{const cards=[...section.querySelectorAll('.team-card')];section.hidden=cards.length>0&&!cards.some(card=>!card.hidden);});};
  const f=document.querySelector('#staff-edit');if(!f)return;
  f.onsubmit=async e=>{e.preventDefault();if(!allowed())return;const d=new FormData(f),isNew=part[2]==='new';const payload={action:isNew?'create':'update',full_name:String(d.get('full_name')||'').trim(),stations:d.getAll('stations'),additional_roles:d.getAll('additional_roles'),photo_url:String(d.get('photo_url')||'').trim(),biography:String(d.get('biography')||'').trim()};
   if(isNew){payload.email=d.get('email');payload.password=d.get('password');payload.role=d.get('role');if(!payload.stations.length){notice='Select at least one station for this staff account.';refresh();return;}if(String(payload.password||'').length<12){notice='Use a temporary password with at least 12 characters.';refresh();return;}}else{payload.id=part[2];const p=rows.find(x=>x.id===part[2]);if(p&&!['director','manager'].includes(p.role))payload.active=d.has('active');}
   const b=f.querySelector('button');b.disabled=true;notice='';
   try{const {data,error}=await db.functions.invoke('staff-admin',{body:payload});if(error||!data?.ok){let detail=data?.error;if(error?.context){try{detail=(await error.context.json()).error||detail;}catch{}}throw new Error(detail||error?.message||'Account update failed.');}
   notice=isNew?'Staff account created.':'Staff account updated.';loaded=false;location.hash='manage/staff';refresh();
   }catch(err){notice=err.message;refresh();}
  };
 }
 return {view,bind};
}
