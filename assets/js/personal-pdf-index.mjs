// Persistent extracted text only. Read original PDFs through the Android range bridge.
const DB='last-light-ai-pdf-text-v1',MAX_PAGES=2000,MAX_BOOK=2000000,MAX_TOTAL=40000000;
let connection,indexing=false;
function db(){
 if(!connection)connection=new Promise((resolve,reject)=>{
  const req=indexedDB.open(DB,1);
  req.onupgradeneeded=()=>{req.result.createObjectStore('meta',{keyPath:'id'});req.result.createObjectStore('pages');};
  req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();connection=null;};resolve(req.result);};
  req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Close other library pages and retry'));
 }).catch(e=>{connection=null;throw e;});
 return connection;
}
async function tx(stores,mode,fn){
 const d=await db();return new Promise((resolve,reject)=>{
  const t=d.transaction(stores,mode);let req;
  t.oncomplete=()=>resolve(req?.result);t.onerror=()=>reject(t.error||Error('Index storage failed'));t.onabort=()=>reject(t.error||Error('Index update interrupted'));
  try{req=fn(t);}catch(e){t.abort();reject(e);}
 });
}
const metadata=()=>tx(['meta'],'readonly',t=>t.objectStore('meta').getAll());
const pages=id=>tx(['pages'],'readonly',t=>t.objectStore('pages').get(id));
const uuid=id=>/^[a-f0-9-]{36}$/.test(id);
const valid=x=>x&&(uuid(x.id)||(uuid(x.zimId)&&typeof x.path==='string'&&x.path.length>0&&x.path.length<=4096&&x.id==='zim:'+x.zimId+':'+x.path))&&typeof x.name==='string'&&Number.isSafeInteger(x.size)&&x.size>0;
const same=(m,x)=>m&&x&&m.name===x.name&&m.size===x.size&&m.archiveSize===x.archiveSize;
const save=(m,p)=>tx(['meta','pages'],'readwrite',t=>{t.objectStore('meta').put(m);t.objectStore('pages').put(p,m.id);});
const drop=id=>tx(['meta','pages'],'readwrite',t=>{t.objectStore('meta').delete(id);t.objectStore('pages').delete(id);});
const pause=()=>new Promise(r=>setTimeout(r,0));
export async function linkedPdfs(){
 const r=await fetch('/native/resources.json',{cache:'no-store'});if(!r.ok)throw Error('Linked PDF list unavailable');
 const items=await r.json();if(!Array.isArray(items))throw Error('Invalid PDF library');
 return items.filter(valid);
}
async function linkedZims(){
 const r=await fetch('/native/zims.json',{cache:'no-store'});if(!r.ok)throw Error('Linked Kiwix list unavailable');
 const rows=await r.json();if(!Array.isArray(rows))throw Error('Invalid Kiwix list');return rows.filter(x=>x&&uuid(x.id));
}
export async function discoverEmbeddedPdfs(progress=()=>{},stop=()=>false){
 const items=[],notes=[];
 for(const book of await linkedZims()){
  if(stop())break;if(book.available===false){notes.push((book.title||book.name)+': unavailable');continue;}
  progress(book.title||book.name);
  try{
   const r=await fetch('/native/zim-pdfs.json?id='+encodeURIComponent(book.id),{cache:'no-store'});if(!r.ok)throw Error('Catalogue unavailable');
   const data=await r.json();if(data.error)throw Error(data.error);
   for(const file of Array.isArray(data.files)?data.files:[]){
    const item={id:'zim:'+book.id+':'+file.path,zimId:book.id,path:file.path,archiveSize:book.size,archive:book.title||book.name,name:file.name||String(file.path).split('/').pop(),size:file.size,available:true};
    if(valid(item))items.push(item);
   }
   if(data.status!=='Complete')notes.push((book.title||book.name)+': '+data.status);
  }catch(e){notes.push((book.title||book.name)+': catalogue unavailable');}
 }
 return {items,notes};
}
async function liveZimRecords(saved){
 if(!saved.some(m=>m.zimId))return [];
 const archives=new Map((await linkedZims()).map(x=>[x.id,x]));
 return saved.filter(m=>m.zimId&&archives.has(m.zimId)).map(m=>({...m,available:archives.get(m.zimId).available!==false&&archives.get(m.zimId).size===m.archiveSize}));
}
export async function embeddedIndexStatus(){
 const saved=await metadata();return (await liveZimRecords(saved)).filter(x=>x.available!==false);
}
export async function indexStatus(items){
 const saved=new Map((await metadata()).map(m=>[m.id,m]));
 return items.map(x=>({item:x,index:same(saved.get(x.id),x)&&x.available!==false?saved.get(x.id):null}));
}
async function extract(item,stop,progress,allowance){
 const pdfjs=await import('../vendor/pdfjs/pdf.mjs');
 const {CHUNK,AndroidPdfRange}=await import('./native-pdf-range.mjs');
 pdfjs.GlobalWorkerOptions.workerSrc=new URL('../vendor/pdfjs/pdf.worker.mjs',import.meta.url).href;
 if(!globalThis.pdfjsWorker?.WorkerMessageHandler){const w=await import('../vendor/pdfjs/pdf.worker.mjs');globalThis.pdfjsWorker={WorkerMessageHandler:w.WorkerMessageHandler};}
 if(!globalThis.LastLightPdf)throw Error('Android PDF reader unavailable');
 const actual=JSON.parse(item.zimId?LastLightPdf.describeZimPdf(item.zimId,item.path):LastLightPdf.describe(item.id));if(actual.error||actual.size!==item.size)throw Error('Original changed or unavailable; scan PDF folder again');
 let task,readError=null;
 try{
  const range=new AndroidPdfRange(item.id,item.size,item.name,e=>{readError=e;task?.destroy().catch(()=>{});},item.zimId?item:null);
  task=pdfjs.getDocument({range,rangeChunkSize:CHUNK,isEvalSupported:false,disableAutoFetch:true,disableStream:true});
  const doc=await task.promise;const rows=[];let chars=0,read=0,failed=0,partial=false;
  for(let n=1;n<=doc.numPages;n++){
   if(stop())return null;
   if(n>MAX_PAGES||chars>=allowance){partial=true;break;}
   let pg;
   try{
    pg=await doc.getPage(n);const c=await pg.getTextContent();
    const full=c.items.map(i=>i.str||'').join(' ').replace(/\s+/g,' ').trim();
    const text=full.slice(0,Math.min(12000,allowance-chars));if(full.length>text.length)partial=true;
    if(text){rows.push({page:n,text});chars+=text.length;}
   }catch(e){if(readError)throw readError;failed++;}
   finally{pg?.cleanup();}
   read=n;progress(n,doc.numPages);if(n%4===0)await pause();
  }
  if(stop())return null;
  return {meta:{id:item.id,name:item.name,size:item.size,...(item.zimId?{zimId:item.zimId,path:item.path,archiveSize:item.archiveSize,archive:item.archive}:{}),pages:doc.numPages,read,textPages:rows.length,failed,chars,partial:partial||failed>0},rows};
 }finally{if(task)await task.destroy().catch(()=>{});}
}
export async function indexLinked(items,{stop=()=>false,progress=()=>{},rebuild=false}={}){
 if(indexing)throw Error('Indexing already running');
 indexing=true;let added=0,skipped=0,failed=0;const errors=[];
 try{
  const old=await metadata();
  const live=new Map([...(await linkedPdfs()),...(await liveZimRecords(old)),...items.filter(x=>valid(x)&&x.zimId)].map(x=>[x.id,x]));
  for(const m of old)if(!live.has(m.id))await drop(m.id);
  const byId=new Map(old.filter(m=>live.has(m.id)).map(m=>[m.id,m]));
  let used=[...byId.values()].reduce((n,m)=>n+m.chars,0);
  for(const item of items.filter(valid)){
   if(stop())break;
   const current=live.get(item.id),previous=byId.get(item.id);
   if(!current||current.available===false){failed++;errors.push(item.name+': unavailable');continue;}
   if(!rebuild&&same(previous,current)){skipped++;continue;}
   const allowance=Math.min(MAX_BOOK,MAX_TOTAL-used+(previous?.chars||0));
   if(allowance<=0){failed++;errors.push(item.name+': index size limit reached');continue;}
   try{
    progress({name:item.name,page:0,total:0,added,skipped,failed});
    const result=await extract(current,stop,(page,total)=>progress({name:item.name,page,total,added,skipped,failed}),allowance);
    if(!result)break;
    await save(result.meta,result.rows);used+=result.meta.chars-(previous?.chars||0);byId.set(item.id,result.meta);added++;
   }catch(e){failed++;errors.push(item.name+': '+(e?.message||'Indexing failed').slice(0,120));}
  }
  return {added,skipped,failed,stopped:stop(),errors};
 }finally{indexing=false;}
}
const STOP=new Set('what how where why when which does do did is are a an the of to for in and or on with from can could should would my me i it explain tell please use using signs symptoms about detail detailed according pdf pdfs book books manual reference references library literature quote verbatim passage relevant identify document documents page number source sources recommend recommended recommendation calculate calculating total answer emergency preparedness'.split(' '));
function terms(q){return [...new Set((q.toLowerCase().match(/[a-z0-9][a-z0-9-]+/g)||[]).filter(w=>!STOP.has(w)))].slice(0,12);}
function count(s,words){return words.reduce((n,w)=>n+(s.includes(w)?1:0),0);}
function bestExcerpt(text,words){
 const lower=text.toLowerCase();let best=0,score=-1;
 for(let i=0;i<text.length;i+=240){const n=count(lower.slice(i,i+500),words);if(n>score){best=i;score=n;}}
 return {text:text.slice(best,best+500).trim(),coverage:score};
}
export async function searchPersonalPdfs(q){
 const words=terms(q);if(!words.length)return {hits:[],indexed:0};
 const saved=await metadata();if(!saved.length)return {hits:[],indexed:0};
 const live=new Map([...(await linkedPdfs()),...(await liveZimRecords(saved))].map(x=>[x.id,x]));
 const ready=saved.filter(m=>m.textPages&&live.get(m.id)?.available!==false&&same(m,live.get(m.id)));
 const ranked=[];const deadline=Date.now()+3500;let searched=0;
 ready.sort((a,b)=>count(b.name.toLowerCase(),words)-count(a.name.toLowerCase(),words));
 for(const m of ready){
  if(Date.now()>=deadline)break;
  const titleMatches=count(m.name.toLowerCase(),words);
  for(const row of await pages(m.id)||[]){
   const coverage=count(row.text.toLowerCase(),words);
   if(!coverage||coverage<Math.min(words.length,2)&&!titleMatches)continue;
   const excerpt=bestExcerpt(row.text,words);if(excerpt.coverage<1)continue;
   ranked.push({id:m.id,...(m.zimId?{zimId:m.zimId,path:m.path,archive:m.archive}:{}),book:m.name.replace(/\.pdf$/i,'').replace(/_/g,' '),page:row.page,text:excerpt.text,score:4*excerpt.coverage+coverage+3*titleMatches,titleMatches});
   ranked.sort((a,b)=>b.score-a.score);if(ranked.length>2)ranked.pop();
  }
  searched++;await pause();
 }
 return {hits:ranked,indexed:ready.length,searched,partial:searched<ready.length};
}
