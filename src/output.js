export function createOutput({getDb,getProfile,esc,refresh,getStations}){
 const ids=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 let sessions=[],handoffs=[],busy='',notice='',loaded=false,owner='',tvLayout='studio-grid',lowerThird='',programmeTitle='',presenterName='',ticker='',tickerLabel='';
 const p=()=>getProfile(),allowed=()=>p()?.active&&['director','manager'].includes(p().role);
 const name=id=>getStations().find(s=>s.station===id)?.station_name||id;
 async function responseError(error,data){let detail=data?.error;if(error?.context?.json){try{const body=await error.context.json();detail=body.error||detail;}catch{}}return detail||error?.message||'Station output request failed.';}
 function view(){
  if(!allowed())return '<h1>Access denied</h1><a href="#portal">Staff portal</a>';
  const escVal=esc;
  return '<p><a href="#portal">Staff portal</a> · <a href="#manage">Management</a></p><h1>Public station output</h1><p>Start or stop each station\'s direct WebRTC output to The Prime Society website. TV presentation graphics are composed in the public TV player.</p>'+
   (notice?'<p role="status" class="notice">'+escVal(notice)+'</p>':'')+
   '<article><h2>TV programme switcher</h2><label>Camera arrangement<select id="tv-layout"><option value="studio-grid" '+(tvLayout==='studio-grid'?'selected':'')+'>Studio grid</option><option value="reporter-side-by-side" '+(tvLayout==='reporter-side-by-side'?'selected':'')+'>Reporter side-by-side</option><option value="reporter-full" '+(tvLayout==='reporter-full'?'selected':'')+'>Reporter full screen</option></select></label>'+
   '<label>Live location / lower-third<input id="tv-lower-third" maxlength="120" value="'+escVal(lowerThird)+'" placeholder="e.g. Kakamega County"></label>'+
   '<label>Programme title<input id="tv-programme-title" maxlength="100" value="'+escVal(programmeTitle)+'" placeholder="e.g. Prime Time News"></label>'+
   '<label>Presenter / anchor<input id="tv-presenter-name" maxlength="80" value="'+escVal(presenterName)+'" placeholder="Presenter name"></label>'+
   '<label>Ticker label (optional)<input id="tv-ticker-label" maxlength="32" value="'+escVal(tickerLabel)+'" placeholder="BREAKING, SPORTS, WEATHER, LIVE"></label>'+'<label>Ticker text<input id="tv-ticker" maxlength="240" value="'+escVal(ticker)+'" placeholder="Leave blank to hide the ticker"></label>'+
   '<p>These graphics are applied when you start the TV public output. Stop and restart to apply changes to an already-running output.</p></article>'+
   (!loaded?'<p>Loading output status…</p>':'<button id="refresh-live-oversight">Refresh live oversight</button><div class="cards">'+ids.map(id=>{const h=handoffs.find(x=>x.station===id);return '<article><h3>'+escVal(name(id))+' · Programme handover</h3>'+(h?'<p>'+escVal(h.programme_title)+' — '+escVal(h.presenter_name||'Presenter not specified')+'</p><p>'+escVal(h.handover_note||'No handover note')+'</p><small>'+escVal(new Date(h.handed_over_at).toLocaleString())+'</small>':'<p>No handover recorded yet.</p>')+'</article>';}).join('')+'</div>'+ids.map(id=>{const s=sessions.find(x=>x.station===id),active=s?.status==='active';return '<article><h2>'+escVal(name(id))+'</h2><p>Status: <strong>'+(active?'ON AIR':'OFF AIR')+'</strong></p><p>'+(id==='mega_prime_tv'?'TV picture, presenter graphics and news ticker.':'Live radio audio output.')+'</p><button class="output-action onair-toggle '+(active?'on':'off')+'" data-station="'+id+'" data-action="'+(active?'stop':'start')+'" '+(busy===id?'disabled':'')+'><span class="onair-dot"></span><span>'+(busy===id?'PLEASE WAIT…':active?'ON AIR':'OFF AIR')+'</span></button></article>';}).join(''))+
   '<p><strong>Security:</strong> Only authorised staff can start or stop output. The player will not report ON AIR unless LiveKit confirms a real published media track.</p>';
 }
 async function load(){
  if(!allowed()||!getDb())return;
  const who=p().id;
  const [outputResult,handoverResult]=await Promise.all([
   getDb().from('station_output_sessions').select('station,status,egress_id,started_at').order('started_at',{ascending:false}),
   getDb().from('station_programme_handoffs').select('station,presenter_name,handover_note,handed_over_at,station_programmes(title)').order('handed_over_at',{ascending:false}).limit(30)
  ]);
  if(owner!==who)return;
  if(outputResult.error){notice='Output status unavailable. Apply the station output migration first.';sessions=[];}else{sessions=outputResult.data||[];const live=await Promise.all(ids.map(station=>getDb().functions.invoke('station-output-control',{body:{action:'status',station}})));sessions=ids.map((station,i)=>({station,status:!live[i].error&&live[i].data?.status==='active'?'active':'stopped'}));}
  const hd=handoverResult.error?[]:(handoverResult.data||[]);
  handoffs=hd.map(x=>({...x,programme_title:x.station_programmes?.title||'Programme'})).filter((x,i,a)=>a.findIndex(y=>y.station===x.station)===i);
  loaded=true;refresh();
 }
 async function bind(){
  if(!allowed()){loaded=false;sessions=[];owner='';return;}
  if(owner!==p().id){owner=p().id;loaded=false;sessions=[];}
  if(!loaded){await load();return;}
  const el=s=>document.querySelector(s);
  el('#refresh-live-oversight')?.addEventListener('click',()=>load());
  el('#tv-layout')?.addEventListener('change',e=>tvLayout=e.target.value);
  el('#tv-lower-third')?.addEventListener('input',e=>lowerThird=e.target.value.slice(0,120));
  el('#tv-programme-title')?.addEventListener('input',e=>programmeTitle=e.target.value.slice(0,100));
  el('#tv-presenter-name')?.addEventListener('input',e=>presenterName=e.target.value.slice(0,80));
  el('#tv-ticker')?.addEventListener('input',e=>ticker=e.target.value.slice(0,240));
  el('#tv-ticker-label')?.addEventListener('input',e=>tickerLabel=e.target.value.slice(0,32));
  document.querySelectorAll('.output-action').forEach(button=>button.onclick=async()=>{
   if(!allowed()||busy)return;
   const station=button.dataset.station,action=button.dataset.action;
   if(station==='mega_prime_tv'){
    tvLayout=el('#tv-layout')?.value||tvLayout;
    lowerThird=(el('#tv-lower-third')?.value||'').trim().slice(0,120);
    programmeTitle=(el('#tv-programme-title')?.value||'').trim().slice(0,100);
    presenterName=(el('#tv-presenter-name')?.value||'').trim().slice(0,80);
    ticker=(el('#tv-ticker')?.value||'').trim().slice(0,240);
    tickerLabel=(el('#tv-ticker-label')?.value||'').trim().slice(0,32);
   }
   busy=station;notice='';refresh();
   const {data,error}=await getDb().functions.invoke('station-output-control',{body:{action,station,layout:tvLayout,lower_third:lowerThird,programme_title:programmeTitle,presenter_name:presenterName,ticker,ticker_label:tickerLabel}});
   busy='';
   if(error||data?.error)notice=await responseError(error,data);
   else notice=action==='start'?'Public station output started.':'Public station output stopped.';
   await load();
  });
 }
 return {view,bind};
}
