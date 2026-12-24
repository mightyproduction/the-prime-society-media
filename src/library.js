import { uploadStationFile } from './media-upload.js';
export function createLibrary({getDb,getProfile,esc,refresh,getStations}){
 const ids=['mega_prime_radio','midul_pes_radio','mega_prime_tv'];
 let items=[],folders=[],loaded=false,loading=false,notice='',userId=null;
 const profile=()=>getProfile();
 const roles=()=>profile()?.active?[profile().role,...(profile().additional_roles||[])]:[];
 const manage=()=>roles().some(x=>['director','manager'].includes(x));
 const allowed=()=>manage()||roles().some(x=>['broadcaster','news_anchor','reporter'].includes(x));
 const stations=()=>ids.filter(x=>manage()||(profile()?.stations||[]).includes(x));
 const name=id=>getStations().find(s=>s.station===id)?.station_name||id;
 const link=(p,t)=>'<a class="action" href="#'+p+'">'+esc(t)+'</a>';
 const msg=()=>notice?'<p class="notice" role="status">'+esc(notice)+'</p>':'';
 const opts=(values,selected)=>values.map(([v,t])=>'<option value="'+esc(v)+'" '+(v===selected?'selected':'')+'>'+esc(t)+'</option>').join('');
 function view(route){
  if(!allowed())return '<h1>Access denied</h1><a href="#portal">Staff portal</a>';
  const [,station]=route.split('/');
  let out='<p><a href="#portal">Staff portal</a> · <a href="#library">Media library</a></p>'+msg()+'<h1>Station media library</h1>';
  if(!station)return out+stations().map(s=>'<article><h2>'+esc(name(s))+'</h2>'+link('library/'+s,'Open library')+'</article>').join('');
  if(!stations().includes(station))return out+'<p>Station access denied.</p>';
  out+='<h2>'+esc(name(station))+'</h2>';
  if(!loaded)return out+'<p>Loading library…</p>';
  const fs=folders.filter(f=>f.station===station);
  if(manage())out+='<article><h3>Manage folders</h3><form id="folder-create"><label>Folder name<input name="name" required maxlength="100"></label><button>Create folder</button></form>'+fs.map(f=>'<form class="folder-rename" data-id="'+esc(f.id)+'"><label>Folder name<input name="name" required maxlength="100" value="'+esc(f.name)+'"></label><button>Rename</button></form>').join('')+'</article>';
  out+='<article><h3>Upload media</h3><form id="media-upload"><label>Title<input name="title" required maxlength="160"></label><label>Folder<select name="folder">'+opts([['','Unfiled'],...fs.map(f=>[f.id,f.name])],'')+'</select></label><label>Audio or video<input type="file" name="file" accept="audio/*,video/*,.mp3,.m4a,.aac,.wav,.ogg,.flac,.opus,.mp4,.m4v,.mov,.webm,.mkv" required></label><p id="media-upload-status" role="status">Uploads are reviewed by management before appearing to staff.</p><button>Upload</button></form></article>';
  out+='<h3>Media</h3>';
  const list=items.filter(x=>x.station===station);
  if(!list.length)out+='<p>No media yet.</p>';
  for(const x of list){const f=fs.find(y=>y.id===x.folder_id);out+='<article><h3>'+esc(x.title)+'</h3><p>'+esc(f?.name||'Unfiled')+' · '+(x.is_published?'Approved':'Pending review')+'</p><button class="preview-media" data-id="'+esc(x.id)+'">Preview</button><div id="preview-'+esc(x.id)+'"></div>';
   if(manage())out+='<form class="media-review" data-id="'+esc(x.id)+'"><label>Folder<select name="folder">'+opts([['','Unfiled'],...fs.map(f=>[f.id,f.name])],x.folder_id||'')+'</select></label><label><input class="check" type="checkbox" name="approved" '+(x.is_published?'checked':'')+'> Approved for station</label><button>Save</button></form>';
   out+='</article>';
  }
  return out;
 }
 function reload(){loaded=false;loading=false;refresh();}
 function bind(route){
  if(!allowed())return;const p=profile(),db=getDb(),station=route.split('/')[1];
  if(userId!==p.id){userId=p.id;loaded=false;loading=false;items=[];folders=[];notice='';}
  if(!station||!stations().includes(station)||!db)return;
  if(!loaded&&!loading){loading=true;Promise.all([db.from('media_folders').select('*').order('name'),db.from('media_library').select('*').order('created_at',{ascending:false})]).then(([a,b])=>{loading=false;loaded=true;folders=a.data||[];items=b.data||[];notice=a.error?.message||b.error?.message||'';refresh();});}
  const run=async(fn,button)=>{button.disabled=true;try{const result=await fn();if(result?.error)throw result.error;notice='Saved.';reload();}catch(e){notice=e.message||'Operation failed.';refresh();}};
  const fc=document.querySelector('#folder-create');if(fc)fc.onsubmit=e=>{e.preventDefault();const name=String(new FormData(fc).get('name')).trim();if(name)run(()=>db.from('media_folders').insert({station,name}),fc.querySelector('button'));};
  document.querySelectorAll('.folder-rename').forEach(f=>f.onsubmit=e=>{e.preventDefault();const name=String(new FormData(f).get('name')).trim();if(name)run(()=>db.from('media_folders').update({name}).eq('id',f.dataset.id),f.querySelector('button'));});
  const up=document.querySelector('#media-upload');if(up)up.onsubmit=e=>{e.preventDefault();const d=new FormData(up),file=d.get('file'),title=String(d.get('title')).trim();if(!title||!file?.size)return;
   const ext=(file.name.split('.').pop()||'').toLowerCase();
   const videoExt=['mp4','m4v','mov','webm','mkv','avi','ogv'];
   const audioExt=['mp3','m4a','aac','wav','ogg','flac','opus','oga','wma'];
   const kind=file.type?.startsWith('video/')?'video':file.type?.startsWith('audio/')?'audio':videoExt.includes(ext)?'video':audioExt.includes(ext)?'audio':'';
   if(!kind){notice='This file type is not supported. Choose MP3, M4A, WAV, OGG, MP4, MOV or WEBM.';refresh();return;}
   const status=up.querySelector('#media-upload-status'),button=up.querySelector('button');if(status)status.textContent='Uploading '+file.name+'…';
   run(async()=>{const uuid=globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);const path=p.id+'/'+uuid+'/'+file.name.replace(/[^a-zA-Z0-9._-]/g,'_');const bucket=db.storage.from('station-media');const contentType=file.type||(kind==='video'?(ext==='mov'?'video/quicktime':ext==='webm'?'video/webm':'video/mp4'):(ext==='m4a'?'audio/mp4':ext==='wav'?'audio/wav':ext==='ogg'||ext==='oga'?'audio/ogg':ext==='flac'?'audio/flac':ext==='aac'?'audio/aac':ext==='opus'?'audio/opus':'audio/mpeg'));const a=await uploadStationFile(db,path,file,contentType,percent=>{if(status)status.textContent='Uploading '+file.name+'… '+percent+'%';});if(a.error)return a;
    const b=await db.from('media_library').insert({station,title,uploaded_by:p.id,media_type:kind,file_url:path,folder_id:d.get('folder')||null,is_published:false});if(b.error){await bucket.remove([path]);return b;}return b;
   },button);
  };
  document.querySelectorAll('.media-review').forEach(f=>f.onsubmit=e=>{e.preventDefault();const d=new FormData(f);run(()=>db.from('media_library').update({folder_id:d.get('folder')||null,is_published:d.has('approved')}).eq('id',f.dataset.id),f.querySelector('button'));});
  document.querySelectorAll('.preview-media').forEach(b=>b.onclick=async()=>{const x=items.find(i=>i.id===b.dataset.id);if(!x)return;b.disabled=true;const {data,error}=await db.storage.from('station-media').createSignedUrl(x.file_url,300);b.disabled=false;if(error){notice=error.message;refresh();return;}const el=document.createElement(x.media_type==='video'?'video':'audio');el.controls=true;el.src=data.signedUrl;document.getElementById('preview-'+x.id)?.replaceChildren(el);});
 }
 return {view,bind};
}
