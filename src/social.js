export function createSocial({getDb,getProfile,esc,refresh,getStations}){
 const ids=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 let rows=[],loaded=false,loading=false,notice='',owner='';
 const profile=()=>getProfile();
 const roles=()=>profile()?.active?[profile().role,...(profile().additional_roles||[])]:[];
 const management=()=>roles().some(x=>['director','manager'].includes(x));
 const allowed=()=>management()||roles().some(x=>['broadcaster','news_anchor','reporter'].includes(x));
 const name=id=>getStations().find(x=>x.station===id)?.station_name||id;
 const message=()=>notice?'<p class="notice" role="status">'+esc(notice)+'</p>':'';
 function view(){
  if(!allowed())return '<h1>Access denied</h1><a href="#portal">Staff portal</a>';
  let out='<p><a href="#portal">Staff portal</a></p>'+message()+'<section class="hero"><div class="eyebrow">THE PRIME SOCIETY · NEWSROOM & AUDIENCE</div><h1>Social media desk</h1><p>Approved social account links for broadcasters, news anchors, reporters and management.</p></section>';
  if(management())out+='<article><h2>Add an official social account</h2><form id="social-add"><label>Platform<select name="platform"><option value="facebook">Facebook</option><option value="instagram">Instagram</option><option value="youtube">YouTube</option><option value="tiktok">TikTok</option><option value="x">X</option><option value="linkedin">LinkedIn</option></select></label><label>Station (optional)<select name="station"><option value="">Organisation-wide</option>'+ids.map(id=>'<option value="'+id+'">'+esc(name(id))+'</option>').join('')+'</select></label><label>Account label<input name="label" maxlength="120" required placeholder="e.g. The Prime Society Facebook"></label><label>Account URL<input name="url" type="url" required placeholder="https://..."></label><button>Add account</button></form></article>';
  if(!loaded)return out+'<p>Loading approved social accounts…</p>';
  out+='<h2>Approved social accounts</h2>';
  out+=rows.length?'<div class="social-grid">'+rows.filter(x=>x.is_active).map(x=>'<article><div class="eyebrow">'+esc(x.platform.toUpperCase())+'</div><h3>'+esc(x.label)+'</h3><p>'+esc(x.station?name(x.station):'Organisation-wide')+'</p><a class="action" href="'+esc(x.url)+'" target="_blank" rel="noopener noreferrer">Open account</a>'+(management()?'<button class="social-remove" data-id="'+esc(x.id)+'" type="button">Remove account</button>':'')+'</article>').join('')+'</div>':'<article><p>No official social accounts have been added yet. Management can add the organisation’s approved account links above.</p></article>';
  out+='<article class="social-note"><h2>About live social monitoring</h2><p>This desk currently provides approved account access. Automatic timelines, comments, mentions, inbox monitoring and publishing are not connected yet. Those functions require the organisation to authorise each platform’s API access; this page will not pretend a live feed is connected when it is not.</p></article>';
  return out;
 }
 async function load(){
  const db=getDb();if(!db)return;
  const {data,error}=await db.from('social_channels').select('id,platform,station,label,url,is_active,created_at').eq('is_active',true).order('platform').order('label');
  rows=data||[];loaded=true;notice=error?error.message:'';refresh();
 }
 function bind(){
  if(!allowed()||!getDb())return;
  if(owner!==profile()?.id){owner=profile()?.id;loaded=false;rows=[];}
  if(!loaded&&!loading){loading=true;load().finally(()=>{loading=false;});}
  const form=document.querySelector('#social-add');
  if(form&&management())form.onsubmit=async e=>{
   e.preventDefault();const d=new FormData(form),button=form.querySelector('button');button.disabled=true;
   const payload={platform:d.get('platform'),station:d.get('station')||null,label:String(d.get('label')||'').trim(),url:String(d.get('url')||'').trim(),created_by:profile().id};
   const {error}=await getDb().from('social_channels').insert(payload);
   notice=error?error.message:'Social account added to the staff desk.';loaded=false;loading=false;refresh();
  };
  document.querySelectorAll('.social-remove').forEach(button=>button.onclick=async()=>{
   if(!management()||!confirm('Remove this social account from the staff desk?'))return;
   button.disabled=true;const {error}=await getDb().from('social_channels').update({is_active:false,updated_at:new Date().toISOString()}).eq('id',button.dataset.id);
   notice=error?error.message:'Social account removed.';loaded=false;loading=false;refresh();
  });
 }
 return {view,bind};
}
