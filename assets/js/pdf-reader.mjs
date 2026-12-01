import * as pdfjs from '../vendor/pdfjs/pdf.mjs';
pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.mjs', import.meta.url).href;
const $=id=>document.getElementById(id);
const controls=['prev','next','page','zoom-out','zoom-in','fit'];
let doc=null, task=null, blobUrl=null, page=1, zoom=1, key='', busy=false;
const canvas=$('pdf-canvas'), area=$('page-area');
const status=(s)=>{$('reader-status').textContent=s;};
function update(){
 for(const id of controls) $(id).disabled=busy||!doc;
 $('pdf-file').disabled=busy;
 $('prev').disabled=busy||!doc||page<=1;
 $('next').disabled=busy||!doc||page>=doc.numPages;
 $('page').value=page; $('total').textContent=doc?'/ '+doc.numPages:'/ —';
 if(doc)$('page').max=doc.numPages;
}
function savedPage(){try{return Number(localStorage.getItem(key))||1;}catch{return 1;}}
function save(){try{localStorage.setItem(key,String(page));}catch{}}
async function draw(){
 if(!doc)return;
 const p=await doc.getPage(page), base=p.getViewport({scale:1});
 const cssScale=Math.max(.1,(area.clientWidth-8)/base.width)*zoom;
 const css=p.getViewport({scale:cssScale});
 const density=Math.min(window.devicePixelRatio||1,2,Math.sqrt(12000000/(css.width*css.height)),8192/css.width,8192/css.height);
 const viewport=p.getViewport({scale:cssScale*density});
 canvas.width=Math.max(1,Math.floor(viewport.width));canvas.height=Math.max(1,Math.floor(viewport.height));
 canvas.style.width=css.width+'px';canvas.style.height=css.height+'px';canvas.hidden=false;
 await p.render({canvasContext:canvas.getContext('2d'),viewport}).promise;
 area.scrollTop=0;save();status('Page '+page+' of '+doc.numPages+' · '+Math.round(zoom*100)+'% of fit width');
}
async function run(fn){if(busy)return;busy=true;update();try{await fn();}catch(e){status('Unable to read PDF: '+(e?.message||String(e)));}finally{busy=false;update();}}
async function open(source,name,storageKey,isLocal){
 await run(async()=>{
  if(task){await task.destroy();task=null;} if(blobUrl){URL.revokeObjectURL(blobUrl);blobUrl=null;}
  doc=null;page=1;zoom=1;canvas.hidden=true;key=storageKey;$('doc-title').textContent=name;status('Opening PDF…');
  if(isLocal){blobUrl=URL.createObjectURL(source);source=blobUrl;}
  task=pdfjs.getDocument({url:source,isEvalSupported:false,disableAutoFetch:true,disableStream:true});
  doc=await task.promise;page=Math.min(doc.numPages,Math.max(1,savedPage()));await draw();
 });
}
function move(n){if(!doc||busy)return;run(async()=>{page=Math.max(1,Math.min(doc.numPages,Math.round(n)||1));await draw();});}
function resize(z){if(!doc||busy)return;run(async()=>{zoom=Math.max(.5,Math.min(4,z));await draw();});}
$('prev').onclick=()=>move(page-1);$('next').onclick=()=>move(page+1);
$('page').onchange=()=>move(Number($('page').value));
$('zoom-in').onclick=()=>resize(zoom*1.25);$('zoom-out').onclick=()=>resize(zoom/1.25);$('fit').onclick=()=>resize(1);
$('pdf-file').onchange=()=>{const f=$('pdf-file').files[0];if(!f)return;if(!/\.pdf$/i.test(f.name)&&f.type!=='application/pdf'){status('Choose a PDF file.');return;}open(f,f.name,'last-light:pdf:local:'+f.name+':'+f.size+':'+f.lastModified,true);};
const file=new URLSearchParams(location.search).get('file');
if(file){
 if(/^[a-zA-Z0-9_-]+\.pdf$/.test(file))open(new URL(file,location.href).href,file,'last-light:pdf:bundled:'+file,false);
 else status('Invalid PDF name. Return to the library or select a local file.');
}
