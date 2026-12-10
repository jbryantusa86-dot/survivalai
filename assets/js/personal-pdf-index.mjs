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
// Bound catalogue access independently of the excerpt scan.
async function catalogue(path,label){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4000);
 try{
  const r=await fetch(path,{cache:'no-store',signal:controller.signal});
  if(!r.ok)throw Error(label+' unavailable');
  const rows=await r.json();if(!Array.isArray(rows))throw Error('Invalid '+label);
  return rows;
 }finally{clearTimeout(timer);}
}
export async function linkedPdfs(){
 const items=await catalogue('/native/resources.json','PDF catalogue');
 const byId=new Map();for(const item of items.filter(valid)){const old=byId.get(item.id);if(!old||(old.available===false&&item.available!==false))byId.set(item.id,item);}return [...byId.values()];
}
async function linkedZims(){
 const rows=await catalogue('/native/zims.json','Kiwix catalogue');return rows.filter(x=>x&&uuid(x.id));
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
function stem(w){
 if(w.length>4&&w.endsWith('ies'))return w.slice(0,-3)+'y';
 if(w.length>5&&w.endsWith('ing'))return w.slice(0,-3);
 if(w.length>4&&w.endsWith('ed'))return w.slice(0,-2);
 if(w.length>3&&w.endsWith('s')&&!w.endsWith('ss'))return w.slice(0,-1);
 return w;
}
function terms(q){return [...new Set((q.toLowerCase().match(/[a-z0-9]+/g)||[]).filter(w=>w.length>1&&!STOP.has(w)).map(stem))].slice(0,12);}
function count(s,words){const present=new Set((s.toLowerCase().match(/[a-z0-9]+/g)||[]).map(stem));return words.reduce((n,w)=>n+(present.has(w)?1:0),0);}
// Match whole normalized words and return a contiguous excerpt of original page text.
export function bestPdfExcerpt(text,words){
 const wanted=new Set(words),found=[];
 for(const m of text.matchAll(/[a-z0-9]+/gi)){const w=stem(m[0].toLowerCase());if(wanted.has(w))found.push({w,start:m.index,end:m.index+m[0].length});}
 const coverage=new Set(found.map(x=>x.w)).size;
 if(!coverage)return {text:'',coverage:0,pageCoverage:0};
 let left=0,best=0,start=found[0].start;const counts=new Map();
 for(let right=0;right<found.length;right++){
  const hit=found[right];counts.set(hit.w,(counts.get(hit.w)||0)+1);
  while(left<right&&hit.end-found[left].start>440){const w=found[left++].w,n=counts.get(w)-1;if(n)counts.set(w,n);else counts.delete(w);}
  if(counts.size>best){best=counts.size;start=found[left].start;}
 }
 let lo=Math.max(0,start-40);if(lo>0){const gap=text.slice(lo,start).search(/\s/);if(gap>=0)lo+=gap+1;else lo=start;}
 let hi=Math.min(text.length,lo+500);if(hi<text.length){const last=text.lastIndexOf(' ',hi);if(last>lo+440)hi=last;}
 const excerpt=text.slice(lo,hi).trim();
 // Score the actual returned quotation, not terms outside its final boundary.
 return {text:excerpt,coverage:count(excerpt,words),pageCoverage:coverage};
}
export async function searchPersonalPdfs(q){
 const words=terms(q);if(!words.length)return {hits:[],indexed:0};
 const saved=await metadata();if(!saved.length)return {hits:[],indexed:0};
 // A catalogue outage in one library must not block results from the other.
 // Never trust stale cached records when their current catalogue cannot be verified.
 const [direct,embedded]=await Promise.allSettled([linkedPdfs(),liveZimRecords(saved)]);
 const unavailable=[];
 if(direct.status==='rejected')unavailable.push('PDF catalogue');
 if(embedded.status==='rejected')unavailable.push('Kiwix catalogue');
 const live=new Map([...(direct.status==='fulfilled'?direct.value:[]),...(embedded.status==='fulfilled'?embedded.value:[])].map(x=>[x.id,x]));
 const candidates=saved.filter(m=>m.textPages);
 const ready=candidates.filter(m=>live.get(m.id)?.available!==false&&same(m,live.get(m.id)));
 const unavailableBooks=candidates.filter(m=>(m.zimId?embedded.status:direct.status)==='fulfilled'&&(!same(m,live.get(m.id))||live.get(m.id)?.available===false)).length;
 const ranked=[];const deadline=Date.now()+3500;let searched=0,limited=false,failed=0;
 const ordered=ready.map(m=>({m,titleMatches:count(m.name,words)})).sort((a,b)=>b.titleMatches-a.titleMatches);
 for(const {m,titleMatches} of ordered){
  if(Date.now()>=deadline){limited=true;break;}
  let rows;try{rows=await pages(m.id);if(!Array.isArray(rows))throw Error('Missing extracted pages');}catch{failed++;continue;}
  const best=[];let complete=true,corrupt=false;
  for(let i=0;i<rows.length;i++){
   if(i%16===0&&Date.now()>=deadline){complete=false;limited=true;break;}
   const row=rows[i];if(!row||typeof row.text!=='string'||!Number.isInteger(row.page)||row.page<1){corrupt=true;continue;}
   const excerpt=bestPdfExcerpt(row.text,words);
   if(!excerpt.coverage||excerpt.pageCoverage<Math.min(words.length,2)&&!titleMatches)continue;
   best.push({id:m.id,...(m.zimId?{zimId:m.zimId,path:m.path,archive:m.archive}:{}),book:m.name.replace(/\.pdf$/i,'').replace(/_/g,' '),page:row.page,text:excerpt.text,score:6*excerpt.coverage+Math.min(2,Math.max(0,excerpt.pageCoverage-excerpt.coverage))+3*titleMatches,titleMatches});
   best.sort((a,b)=>b.score-a.score||a.page-b.page);if(best.length>2)best.pop();
  }
  ranked.push(...best);ranked.sort((a,b)=>b.score-a.score||a.page-b.page);if(ranked.length>12)ranked.length=12;
  if(corrupt)failed++;
  if(complete){if(!corrupt)searched++;}else break;await pause();
 }
 // Give multiple books a chance before filling spare slots with additional pages.
 const unique=[],extra=[],seen=new Set();
 for(const hit of ranked){if(seen.has(hit.id))extra.push(hit);else{seen.add(hit.id);unique.push(hit);}}
 const hits=[...unique,...extra].slice(0,4).sort((a,b)=>b.score-a.score||a.page-b.page);
 return {hits,indexed:ready.length,searched,failed,unavailable,unavailableBooks,partial:unavailable.length>0||unavailableBooks>0||limited||searched<ready.length};
}
