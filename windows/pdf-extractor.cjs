'use strict';
const {pageRange,rankPages,coverage}=require('./pdf-grounding.cjs');
const {serve,isLocal}=require('./local-files.cjs');
const origin='lastlight://desktop',extractUrl=origin+'/windows-pdf-extract.html';
const assetPaths=new Set(['/windows-pdf-extract.html','/windows-pdf-extract.mjs','/assets/vendor/pdfjs/pdf.mjs','/assets/vendor/pdfjs/pdf.worker.mjs']);
function allowedRequest(value,id,method='GET'){
 try{
  const u=new URL(value);
  return ['GET','HEAD'].includes(method)&&isLocal(value)&&!u.search&&!u.hash&&(assetPaths.has(u.pathname)||(id&&u.pathname==='/linked-pdf/'+id+'.pdf'));
 }catch{return false;}
}
async function createPdfExtractor(BrowserWindow,session,root,linked){
 const isolated=session.fromPartition('ll-pdf-extraction',{cache:false});let active=null;
 await isolated.setProxy({mode:'direct'});
 isolated.setPermissionRequestHandler((_wc,_p,cb)=>cb(false));
 isolated.setPermissionCheckHandler(()=>false);
 isolated.on('will-download',(_e,d)=>d.cancel());
 isolated.webRequest.onBeforeRequest((d,cb)=>cb({cancel:!allowedRequest(d.url,active,d.method)}));
 isolated.protocol.handle('lastlight',req=>{
  if(!allowedRequest(req.url,active,req.method))return new Response('Forbidden',{status:403});
  const match=/^\/linked-pdf\/([a-f0-9-]{36})\.pdf$/.exec(new URL(req.url).pathname);
  return match?linked.serve(match[1],req):serve(root,req);
 });
 return async function(id,question,profile,start,signal){
  const item=linked.items.find(x=>x.id===id);if(!item)throw Error('Select a linked PDF.');
  if(active)throw Error('PDF search already running.');
  const range=pageRange(start,profile),deadline=AbortSignal.timeout(65000),combined=AbortSignal.any([signal,deadline]);
  combined.throwIfAborted();let win;
  const cancel=()=>{if(win&&!win.isDestroyed())win.destroy();};
  active=id;
  try{
   win=new BrowserWindow({show:false,webPreferences:{session:isolated,nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,backgroundThrottling:false,webviewTag:false}});
   const wc=win.webContents;
   wc.setWindowOpenHandler(()=>({action:'deny'}));
   wc.on('will-navigate',e=>e.preventDefault());wc.on('will-redirect',e=>e.preventDefault());wc.on('will-frame-navigate',e=>e.preventDefault());wc.on('will-attach-webview',e=>e.preventDefault());
   combined.addEventListener('abort',cancel,{once:true});
   await win.loadURL(extractUrl);combined.throwIfAborted();
   const scan=await wc.executeJavaScript('globalThis.llExtract('+JSON.stringify(id)+','+range.start+','+range.count+')');
   combined.throwIfAborted();
   if(!scan||!Number.isSafeInteger(scan.total)||scan.total<start||scan.start!==start||scan.end!==Math.min(scan.total,start+range.count-1)||!Array.isArray(scan.pages)||scan.pages.length>range.count||!Number.isSafeInteger(scan.textPages)||!Number.isSafeInteger(scan.skipped))throw Error('Invalid PDF text extraction result.');
   return {sources:rankPages(item,scan,question,profile),coverage:coverage(scan)};
  }catch(e){
   if(signal.aborted)throw Error('PDF search cancelled.');
   if(deadline.aborted)throw Error('PDF search timed out. Try a smaller range using Battery saver.');
   throw Error('PDF search unavailable: '+String(e.message||e).slice(0,150));
  }finally{combined.removeEventListener('abort',cancel);cancel();active=null;}
 };
}
module.exports={createPdfExtractor,allowedRequest};
