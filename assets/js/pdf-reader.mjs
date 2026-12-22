import * as pdfjs from '../vendor/pdfjs/pdf.mjs';
import {CHUNK,AndroidPdfRange} from './native-pdf-range.mjs';
import {listPdfs,readPdf,savePdf,removePdf} from './pdf-library.mjs';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.mjs', import.meta.url).href;
const $=id=>document.getElementById(id);
const controls=['prev','next','page','zoom-out','zoom-in','fit','mark','marks','go-mark','find','find-query'];
let doc=null, task=null, blobUrl=null, page=1, zoom=1, key='', busy=false, searching=false, stopSearch=false, marks=[];
let localFile=null,libraryBusy=false;
const area=$('page-area'),stack=$('page-stack');
let slots=[],layoutDoc=null,layoutWidth=0,layoutZoom=0,renderChain=Promise.resolve(),generation=0,scrollFrame=0,activeRender=null,scrollRenderPending=false;
const nativeHost=location.hostname==='last-light.reference.local';
function menu(open){$('reader-menu').hidden=!open;$('menu-toggle').setAttribute('aria-expanded',String(open));}
$('menu-toggle').onclick=()=>menu($('reader-menu').hidden);
function setFull(on){
 menu(false);$('main-content').classList.toggle('full-reading',on);$('exit-full').hidden=!on;
 if(nativeHost){location.href='/native/reader-fullscreen/'+(on?'on':'off');}
 else if(on&&document.documentElement.requestFullscreen){document.documentElement.requestFullscreen().catch(()=>{});}
 else if(!on&&document.fullscreenElement){document.exitFullscreen().catch(()=>{});}
}
$('full-screen').onclick=()=>setFull(true);$('exit-full').onclick=()=>setFull(false);
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&!nativeHost){$('main-content').classList.remove('full-reading');$('exit-full').hidden=true;}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if($('main-content').classList.contains('full-reading'))setFull(false);else menu(false);}});
function shortTitle(name){return name.replace(/\.pdf$/i,'').replace(/_/g,' ').replace(/\s+/g,' ').trim()||'PDF reader';}
const status=(s)=>{$('reader-status').textContent=s;};
function update(){
 for(const id of controls) $(id).disabled=busy||!doc;
 $('pdf-file').disabled=busy||searching||libraryBusy;
 $('save-copy').disabled=busy||searching||libraryBusy||!doc||!localFile;
 $('protect-storage').disabled=libraryBusy;
 for(const b of $('personal-list').querySelectorAll('button'))b.disabled=busy||searching||libraryBusy;
 $('zoom-in').disabled=busy||!doc||zoom>=4;
 $('zoom-out').disabled=busy||!doc||zoom<=.5;
 $('zoom-level').textContent=Math.round(zoom*100)+'%';
 $('prev').disabled=busy||!doc||page<=1;
 $('next').disabled=busy||!doc||page>=doc.numPages;
 $('page').value=page; $('total').textContent=doc?'/ '+doc.numPages:'/ —';
 if(doc)$('page').max=doc.numPages;
 $('mark').textContent=marks.includes(page)?'Remove bookmark':'Bookmark page';
 $('go-mark').disabled=busy||!doc||!marks.length;
 $('stop-find').disabled=!searching;
 $('find').disabled=busy||!doc||searching;
 $('find-query').disabled=busy||!doc||searching;
}
const libraryStatus=s=>{$('library-status').textContent=s;};
function bytes(n){return n>=1048576?(n/1048576).toFixed(1)+' MB':(n/1024).toFixed(1)+' KB';}
async function refreshLibrary(){
 const list=$('personal-list');list.replaceChildren();
 const entries=await listPdfs();entries.sort((a,b)=>b.saved-a.saved);
 for(const item of entries){
  const row=document.createElement('div');row.className='personal-item';
  const name=document.createElement('strong');name.textContent=item.name;
  const size=document.createElement('div');size.textContent=bytes(item.size);
  const actions=document.createElement('div');actions.className='reader-bar';
  const read=document.createElement('button');read.type='button';read.textContent='Read';read.className='saved-read';
  read.onclick=()=>libraryAction(async()=>{const file=await readPdf(item.id);if(!file)throw Error('Saved file missing; select the original again.');await open(file,item.name,item.key,true,false);libraryStatus('Opened saved copy.');});
  const del=document.createElement('button');del.type='button';del.textContent='Remove copy';del.className='saved-remove';
  del.onclick=()=>{if(confirm('Remove this saved copy of '+item.name+'? The original file is not affected.'))libraryAction(async()=>{await removePdf(item.id);await refreshLibrary();});};
  actions.append(read,del);row.append(name,size,actions);list.append(row);
 }
 let durable=false;try{durable=await navigator.storage?.persisted?.()||false;}catch{}
 libraryStatus(entries.length+' saved '+(entries.length===1?'copy':'copies')+' · '+bytes(entries.reduce((n,e)=>n+e.size,0))+(durable?' · Persistent storage granted':' · Browser-managed storage'));
 update();return entries;
}
async function libraryAction(fn){if(libraryBusy||busy||searching)return;libraryBusy=true;update();try{await fn();}catch(e){libraryStatus('Library: '+(e?.message||String(e)));}finally{libraryBusy=false;update();}}
$('save-copy').onclick=()=>libraryAction(async()=>{
 if(!doc||!localFile)return;
 const entries=await listPdfs();
 if(entries.some(e=>e.key===key)&&!confirm('A file with matching name, size and modification date is already saved. Save another copy?'))return;
 await savePdf(localFile,key);await refreshLibrary();localFile=null;
});
$('protect-storage').onclick=()=>libraryAction(async()=>{
 const granted=await navigator.storage?.persist?.()||false;
 await refreshLibrary();
 if(!granted)libraryStatus('Persistent storage was not granted. Keep the original files.');
});
refreshLibrary().catch(e=>libraryStatus('Library unavailable: '+(e?.message||String(e))));
function savedPage(){try{return Number(localStorage.getItem(key))||1;}catch{return 1;}}
function save(){try{localStorage.setItem(key,String(page));}catch{}}
function refreshMarks(){
 const sel=$('marks');const old=sel.value;sel.replaceChildren(new Option('Saved bookmarks ('+marks.length+')',''));
 for(const n of marks)sel.add(new Option('Page '+n,String(n)));
 if(marks.includes(Number(old)))sel.value=old;
}
function loadMarks(){try{const v=JSON.parse(localStorage.getItem(key+':marks')||'[]');marks=Array.isArray(v)?[...new Set(v.filter(n=>Number.isInteger(n)&&n>=1&&n<=doc.numPages))].sort((a,b)=>a-b):[];}catch{marks=[];}refreshMarks();}
$('mark').onclick=()=>{if(!doc||busy)return;marks=marks.includes(page)?marks.filter(n=>n!==page):[...marks,page].sort((a,b)=>a-b);try{localStorage.setItem(key+':marks',JSON.stringify(marks));}catch{status('Bookmark kept for this session only.');}refreshMarks();update();};
$('go-mark').onclick=()=>{if($('marks').value)move(Number($('marks').value));};
$('stop-find').onclick=()=>{stopSearch=true;};
$('find-form').onsubmit=async e=>{
 e.preventDefault();const q=$('find-query').value.trim().toLocaleLowerCase();if(!doc||busy||searching||!q)return;
 const target=doc, results=$('search-results'), msg=$('find-status');results.replaceChildren();searching=true;stopSearch=false;let hits=0,textPages=0,failed=0,last=0;update();
 try{
 for(let n=1;n<=target.numPages;n++){
  if(stopSearch||target!==doc)break;
  let pg;try{pg=await target.getPage(n);const content=await pg.getTextContent();if(stopSearch||target!==doc)break;
  const txt=content.items.map(i=>i.str||'').join(' ').toLocaleLowerCase();if(txt.trim())textPages++;
  if(txt.includes(q)){hits++;const b=document.createElement('button');b.type='button';b.textContent='Page '+n;b.onclick=()=>move(n);results.append(b);}
  }catch{failed++;}
  last=n;msg.textContent='Searched '+n+' of '+target.numPages+' pages · '+hits+' matching pages';
  if(n%5===0)await new Promise(r=>setTimeout(r,0));
  if(hits>=200)break;
 }
 if(target===doc)msg.textContent=(stopSearch?'Stopped. ':hits>=200?'Result limit reached. ':'')+hits+' matching pages · '+last+' of '+target.numPages+' searched'+(failed?' · '+failed+' unreadable pages':'')+(!textPages?' · No searchable text found; scanned pages may need OCR.':'');
 }finally{searching=false;update();}
};
function resetPages(){
 generation++;if(activeRender)try{activeRender.cancel();}catch{}
 layoutDoc=null;slots=[];stack.replaceChildren();const tail=document.createElement('div');tail.id='page-tail';stack.append(tail);
}
function pageTop(n){return slots[n-1]?.offsetTop||0;}
function currentPage(){
 if(!slots.length)return 1;const y=area.scrollTop+Math.min(16,area.clientHeight/10);
 let lo=0,hi=slots.length-1;
 while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(slots[mid].offsetTop<=y)lo=mid;else hi=mid-1;}
 return lo+1;
}
function updateTail(){
 const tail=$('page-tail'),last=slots[slots.length-1];
 if(tail&&last)tail.style.height=Math.max(0,area.clientHeight-last.offsetHeight-8)+'px';
}
async function layout(){
 const target=doc;if(!target)return;
 const width=Math.max(100,area.clientWidth-8);
 if(layoutDoc===target&&layoutWidth===width&&layoutZoom===zoom){updateTail();return;}
 const first=await target.getPage(page);if(target!==doc)return;
 const base=first.getViewport({scale:1});
 resetPages();layoutDoc=target;layoutWidth=width;layoutZoom=zoom;
 const w=width*zoom,estimated=Math.max(40,w*base.height/base.width);
 const fragment=document.createDocumentFragment(),tail=$('page-tail');
 for(let n=1;n<=target.numPages;n++){
  const slot=document.createElement('div');slot.className='pdf-page';slot.dataset.page=n;slot.style.width=w+'px';slot.style.height=estimated+'px';
  const label=document.createElement('span');label.className='page-label';label.textContent='Page '+n;slot.append(label);slots.push(slot);fragment.append(slot);
 }
 stack.insertBefore(fragment,tail);updateTail();area.scrollTop=pageTop(page);
}
async function renderPage(n,target,epoch){
 const slot=slots[n-1];if(!slot||slot.querySelector('canvas')||epoch!==generation||target!==doc)return;
 const p=await target.getPage(n);if(epoch!==generation||target!==doc)return;
 const base=p.getViewport({scale:1}),cssScale=layoutWidth*layoutZoom/base.width,css=p.getViewport({scale:cssScale});
 const anchor=currentPage(),before=pageTop(anchor),offset=area.scrollTop-before;
 slot.style.width=css.width+'px';slot.style.height=css.height+'px';updateTail();
 if(n<anchor)area.scrollTop=pageTop(anchor)+offset;
 const density=Math.min(window.devicePixelRatio||1,2,Math.sqrt(5000000/(css.width*css.height)),4096/css.width,4096/css.height);
 const viewport=p.getViewport({scale:cssScale*density}),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.floor(viewport.width));canvas.height=Math.max(1,Math.floor(viewport.height));canvas.setAttribute('aria-label','PDF page '+n);
 const rendering=p.render({canvasContext:canvas.getContext('2d'),viewport});activeRender=rendering;
 try{await rendering.promise;}finally{if(activeRender===rendering)activeRender=null;}
 if(epoch===generation&&target===doc){slot.append(canvas);slot.dataset.rendered='true';}
}
function renderNear(){
 const target=doc,epoch=generation;
 renderChain=renderChain.catch(()=>{}).then(async()=>{
  if(!target||target!==doc||epoch!==generation||!slots.length)return;
  const n=currentPage(),wanted=new Set([n]);
  const endY=area.scrollTop+area.clientHeight;
  for(let k=n+1;k<=Math.min(target.numPages,n+5);k++){wanted.add(k);if(pageTop(k)>=endY)break;}
  if(n>1)wanted.add(n-1);
  for(const slot of slots){if(!wanted.has(Number(slot.dataset.page))&&slot.dataset.rendered){const canvas=slot.querySelector('canvas');if(canvas){canvas.width=0;canvas.height=0;canvas.remove();}delete slot.dataset.rendered;}}
  for(const k of wanted){if(epoch!==generation||target!==doc)break;try{await renderPage(k,target,epoch);}catch(e){if(epoch===generation&&target===doc&&e?.name!=='RenderingCancelledException'){const slot=slots[k-1];if(slot)slot.querySelector('.page-label').textContent='Page '+k+' could not render';if(k===n)throw e;}}}
 });
 return renderChain;
}
function reportPage(){save();status('Page '+page+' of '+doc.numPages+' · '+Math.round(zoom*100)+'% of fit width');update();}
async function draw(){
 if(!doc)return;
 await layout();area.scrollTop=pageTop(page);await renderNear();reportPage();
}
function queueScroll(){
 if(scrollFrame)return;
 scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;if(!doc||busy||layoutDoc!==doc)return;const n=currentPage();if(n!==page){page=n;reportPage();}if(scrollRenderPending)return;scrollRenderPending=true;renderNear().catch(e=>status('Unable to render page: '+e.message)).finally(()=>{scrollRenderPending=false;if(doc&&!busy&&slots[currentPage()-1]&&!slots[currentPage()-1].dataset.rendered)queueScroll();});});
}
area.addEventListener('scroll',queueScroll,{passive:true});
let resizeFrame=0;
new ResizeObserver(()=>{if(resizeFrame)cancelAnimationFrame(resizeFrame);resizeFrame=requestAnimationFrame(()=>{if(!doc||busy)return;if(Math.abs(layoutWidth-Math.max(100,area.clientWidth-8))>1){run(draw);}else{updateTail();queueScroll();}});}).observe(area);
async function run(fn){if(busy)return;busy=true;update();try{await fn();}catch(e){status('Unable to read PDF: '+(e?.message||String(e)));}finally{busy=false;update();queueScroll();}}
async function open(source,name,storageKey,isLocal,allowSave=isLocal,nativeSize=null,nativeId=null,embedded=null){
 await run(async()=>{
  resetPages();await renderChain.catch(()=>{});if(task){await task.destroy();task=null;} if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null;}
  doc=null;localFile=null;page=1;zoom=1;marks=[];refreshMarks();$('search-results').replaceChildren();$('find-status').textContent='Searchable text only; scanned pages may need OCR.';key=storageKey;$('doc-title').textContent=shortTitle(name);$('doc-title').title=name;status('Opening PDF…');menu(false);
  const selected=allowSave?source:null;
  if(isLocal){blobUrl=URL.createObjectURL(source);source=blobUrl;}
  const opts={isEvalSupported:false,disableAutoFetch:true,disableStream:true};
  let failure=null;
  if(nativeId&&globalThis.LastLightPdf){
   status('Preparing offline PDF renderer…');
   try{
    if(!globalThis.pdfjsWorker?.WorkerMessageHandler){
     const module=await import('../vendor/pdfjs/pdf.worker.mjs');globalThis.pdfjsWorker={WorkerMessageHandler:module.WorkerMessageHandler};
    }
   }catch(e){throw Error('PDF renderer could not start: '+e.message);}
   status('Reading original PDF through Android…');
   if(!Number.isSafeInteger(nativeSize)||nativeSize<=0)throw Error('Original file size unavailable. Choose a local PDF again.');
   let rejectRead;
   failure=new Promise((_,reject)=>{rejectRead=reject;});
   const range=new AndroidPdfRange(nativeId,nativeSize,name,e=>{
    const error=Error('Android PDF read: '+e.message);rejectRead(error);status(error.message);
    if(task)task.destroy().catch(()=>{});
   },embedded);
   task=pdfjs.getDocument({...opts,range,rangeChunkSize:CHUNK});
  }else if(nativeSize!==null){
   throw Error('Android file reader unavailable. Install the current APK.');
  }else task=pdfjs.getDocument({...opts,url:source});
  doc=await (failure?Promise.race([task.promise,failure]):task.promise);loadMarks();const cited=(nativeId||linked)?Number(new URLSearchParams(location.search).get('page')):0;page=Math.min(doc.numPages,Math.max(1,Number.isInteger(cited)&&cited>0?cited:savedPage()));await draw();localFile=selected;
 });
}
function move(n){if(!doc||busy)return;menu(false);run(async()=>{page=Math.max(1,Math.min(doc.numPages,Math.round(n)||1));await draw();});}
function resize(z,anchor=null){
 if(!doc||busy)return;
 const next=Math.max(.5,Math.min(4,z));if(Math.abs(next-zoom)<.01)return;
 const bounds=area.getBoundingClientRect(),cx=anchor?anchor.x-bounds.left:area.clientWidth/2,cy=anchor?anchor.y-bounds.top:area.clientHeight/2;
 const n=currentPage(),slot=slots[n-1];
 const x=slot?Math.max(0,Math.min(1,(area.scrollLeft+cx-slot.offsetLeft)/Math.max(1,slot.offsetWidth))):.5;
 const y=slot?Math.max(0,Math.min(1,(area.scrollTop+cy-slot.offsetTop)/Math.max(1,slot.offsetHeight))):0;
 menu(false);
 run(async()=>{
   page=n;zoom=next;await layout();
   const target=slots[n-1];if(target){
     // A short page can occupy less than half the viewport. A center-based
     // zoom-out anchor must not scroll above this page into the previous one.
     // Also keep the top-of-viewport page detector inside the selected page.
     const maxOffset=Math.max(0,target.offsetHeight-Math.min(16,area.clientHeight/10)-1);
     const offset=Math.max(0,Math.min(maxOffset,y*target.offsetHeight-cy));
     area.scrollTop=target.offsetTop+offset;
     area.scrollLeft=target.offsetLeft+x*target.offsetWidth-cx;
   }
   await renderNear();page=currentPage();reportPage();
 });
}
// Two-finger pinch commits a bounded PDF re-render at gesture end. One-finger
// panning remains native; do not scale the whole WebView or its navigation.
let pinch=null;
const distance=t=>Math.hypot(t[0].clientX-t[1].clientX,t[0].clientY-t[1].clientY);
const midpoint=t=>({x:(t[0].clientX+t[1].clientX)/2,y:(t[0].clientY+t[1].clientY)/2});
area.addEventListener('touchstart',e=>{
 if(!doc||busy||e.touches.length!==2)return;
 const d=distance(e.touches);if(d<8)return;
 pinch={distance:d,zoom,ratio:1,anchor:midpoint(e.touches)};
 if(e.cancelable)e.preventDefault();
},{passive:false});
area.addEventListener('touchmove',e=>{
 if(!pinch||e.touches.length!==2)return;
 if(e.cancelable)e.preventDefault();
 pinch.ratio=distance(e.touches)/pinch.distance;
},{passive:false});
area.addEventListener('touchend',e=>{
 if(!pinch||e.touches.length>=2)return;
 const gesture=pinch;pinch=null;if(e.cancelable)e.preventDefault();
 if(Math.abs(gesture.ratio-1)>=.04)resize(gesture.zoom*gesture.ratio,gesture.anchor);
},{passive:false});
area.addEventListener('touchcancel',()=>{pinch=null;});
$('prev').onclick=()=>move(page-1);$('next').onclick=()=>move(page+1);
$('page').onchange=()=>move(Number($('page').value));
$('zoom-in').onclick=()=>resize(zoom*1.25);$('zoom-out').onclick=()=>resize(zoom/1.25);$('fit').onclick=()=>resize(1);
$('pdf-file').onchange=()=>{const f=$('pdf-file').files[0];if(!f)return;if(!/\.pdf$/i.test(f.name)&&f.type!=='application/pdf'){status('Choose a PDF file.');return;}open(f,f.name,'last-light:pdf:local:'+f.name+':'+f.size+':'+f.lastModified,true);};
const params=new URLSearchParams(location.search),file=params.get('file'),native=params.get('native'),zim=params.get('zim'),entry=params.get('entry');
const embedded=nativeHost&&zim&&params.get('embedded')==='1';
const linked=location.protocol==='lastlight:'&&location.hostname==='desktop'?params.get('linked'):null;
const pdfThemes=['original','dark','night'];
let theme=pdfThemes.includes(params.get('theme'))?params.get('theme'):'original';
try{
 const guideMode=localStorage.getItem('display-mode');
 if(!pdfThemes.includes(params.get('theme'))){if(guideMode==='mode-nv')theme='night';else if(guideMode==='mode-hc')theme='dark';}
 const saved=localStorage.getItem('ll-pdf-theme');if(pdfThemes.includes(saved))theme=saved;
}catch{}
function setPdfTheme(value){
 if(!pdfThemes.includes(value))value='original';
 document.body.classList.toggle('pdf-light',value==='original');
 document.body.classList.toggle('pdf-dark',value==='dark');
 document.body.classList.toggle('pdf-night',value==='night');
 document.querySelectorAll('[data-pdf-theme]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.pdfTheme===value)));
}
setPdfTheme(theme);
document.querySelectorAll('[data-pdf-theme]').forEach(button=>button.onclick=()=>{const value=button.dataset.pdfTheme;setPdfTheme(value);try{localStorage.setItem('ll-pdf-theme',value);}catch{}});
if(nativeHost){$('native-library-link').hidden=false;$('reader-back').href='../literature.html';}
if(embedded){$('reader-back').href='/native/return-to-kiwix';$('reader-back').setAttribute('aria-label','Back to Kiwix');$('native-library-link').href='/native/return-to-kiwix';$('native-library-link').textContent='Return to Kiwix';$('reader-menu').querySelector('a[href="../index.html"]').hidden=true;$('pdf-file').closest('.reader-bar').hidden=true;$('personal-library').hidden=true;}
if(linked){$('reader-back').href='../linked-library.html';$('native-library-link').hidden=false;$('native-library-link').href='../linked-library.html';$('native-library-link').textContent='Linked PDF library';}
if(!native&&!file&&!zim&&!linked)menu(true);
if(zim&&nativeHost){
 try{
  if(!/^[a-f0-9-]{36}$/.test(zim)||!entry||entry.length>4096)throw Error('Invalid embedded PDF');
  const item=JSON.parse(LastLightPdf.describeZimPdf(zim,entry));if(item.error)throw Error(item.error);
  open(null,item.name,'last-light:pdf:zim:'+zim+':'+entry,false,false,item.size,zim,{zimId:zim,path:entry});
 }catch(e){status('Unable to open embedded PDF: '+e.message);}
}else if(native&&location.hostname==='last-light.reference.local'){
 if(!/^[a-f0-9-]{36}$/.test(native))status('Invalid linked resource.');
 else if(!globalThis.LastLightPdf)status('Android file reader unavailable. Install the current APK.');
 else {
  try{
   const item=JSON.parse(globalThis.LastLightPdf.describe(native));if(item.error)throw Error(item.error);
   open(null,item.name,'last-light:pdf:native:'+native,false,false,item.size,native);
  }catch(e){status('Unable to open linked PDF: '+e.message);}
 }
}else if(linked){
 if(/^[a-f0-9-]{36}$/.test(linked))open(new URL('/linked-pdf/'+linked+'.pdf',location.href).href,params.get('name')||'Linked PDF','last-light:pdf:windows:'+linked,false,false);
 else status('Invalid linked PDF. Return to the library.');
}else if(file){
 if(/^[a-zA-Z0-9_-]+\.pdf$/.test(file))open(new URL(file,location.href).href,file,'last-light:pdf:bundled:'+file,false);
 else status('Invalid PDF name. Return to the library or select a local file.');
}

