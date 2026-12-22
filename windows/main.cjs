'use strict';
const {app,BrowserWindow,protocol,session,Menu,dialog}=require('electron');
const path=require('node:path');
const fs=require('node:fs');
const os=require('node:os');
const assert=require('node:assert/strict');
const {isLocal,serve}=require('./local-files.cjs');
const {LinkedPdfs,scanPdfs}=require('./linked-pdfs.cjs');
const {LinkedZims,scanZims}=require('./linked-zims.cjs');
const {LinkedMaps,scanMaps}=require('./linked-maps.cjs');
const {startReader,allowed,resolveEngine}=require('./kiwix-reader.cjs');
const {ModelLink,OfflineAI}=require('./offline-ai.cjs');
const {retrieve}=require('./guide-grounding.cjs');
const {retrieveZim,articlePath}=require('./zim-grounding.cjs');
const {createPdfExtractor}=require('./pdf-extractor.cjs');
const backup=require('./backup.cjs');
const smoke=process.argv.includes('--ll-smoke-test');
const log=process.env.LL_SMOKE_LOG;
const home='lastlight://desktop/index.html';
const root=path.join(__dirname,'site');
const data=smoke?fs.mkdtempSync(path.join(os.tmpdir(),'last-light-smoke-')):path.join(path.dirname(process.execPath),'Data');
function record(line){if(log)fs.appendFileSync(log,line+'\n');console.log(line);}
try{fs.mkdirSync(data,{recursive:true});app.setPath('userData',data);app.setPath('sessionData',path.join(data,'session'));}catch(e){record('Unable to open portable Data folder: '+e.message);app.exit(1);}
app.setName('Last Light Survival');
app.commandLine.appendSwitch('disable-background-networking');
protocol.registerSchemesAsPrivileged([{scheme:'lastlight',privileges:{standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,stream:true}}]);
let win;
async function waitFor(js,ms=20000){const end=Date.now()+ms;while(Date.now()<end){if(await win.webContents.executeJavaScript(js))return;await new Promise(r=>setTimeout(r,150));}throw Error('Timed out: '+js);}
app.whenReady().then(async()=>{
  if(smoke)record('START: Windows executable smoke test');
  const ses=session.defaultSession,backupUrl='lastlight://desktop/windows-backup.html';
  // A committed restore journal is replayed before catalogs open, including
  // after a power loss between metadata writes and browser-storage recovery.
  const pendingBoot=backup.pending(data);
  if(pendingBoot)backup.applyCatalogs(data,pendingBoot);
  const linked=new LinkedPdfs(data);
  const searchPdf=await createPdfExtractor(BrowserWindow,session,root,linked);
  const zims=new LinkedZims(data);
  const models=new ModelLink(data),ai=new OfflineAI(process.resourcesPath,models),aiUrl='lastlight://desktop/windows-ai.html';
  const guideIndex=JSON.parse(fs.readFileSync(path.join(root,'search','search-index.json'),'utf8'));
  let retrieval=null;
  function stopAI(){retrieval?.abort();ai.stop();}
  async function getSources(question,profile,source,startPage=1){
    if(retrieval||ai.busy||libraryBusy)throw Error('One reference request at a time. Finish the current library operation first.');
    if(typeof question!=='string'||!question.trim()||question.length>1800||!['battery','balanced','performance'].includes(profile))throw Error('Invalid question or profile.');
    const controller=new AbortController();retrieval=controller;
    try{
      if(typeof source!=='string')throw Error('Invalid reference source.');
      const result=source.startsWith('pdf:')?await searchPdf(source.slice(4),question,profile,startPage,controller.signal):{sources:source==='guide'?await retrieve(root,guideIndex,question,profile):await retrieveZim(process.resourcesPath,zims,source,question,profile,controller.signal),coverage:''};
      controller.signal.throwIfAborted();return result;
    }finally{retrieval=null;}
  }
  const aiToken=require('node:crypto').randomBytes(32).toString('hex');
  const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  const linkedMaps=new LinkedMaps(data),mapsUrl='lastlight://desktop/maps.html';
  const zimUrl='lastlight://desktop/zim-library.html';
  const libraryUrl='lastlight://desktop/linked-library.html';
  ses.protocol.handle('lastlight',async req=>{
    const u=new URL(req.url);
    if(isLocal(req.url)&&u.pathname==='/linked-library.html'&&req.method==='GET')return linked.html(u.searchParams.get('q')||'');
    if(isLocal(req.url)&&u.pathname==='/zim-library.html'&&req.method==='GET')return zims.html(u.searchParams.get('q')||'');
    if(isLocal(req.url)&&u.pathname==='/windows/maps.json'&&req.method==='GET')return new Response(JSON.stringify(await linkedMaps.list()),{headers:{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
    if(isLocal(req.url)&&u.pathname.startsWith('/windows/ai/')){
      if(!win||win.isDestroyed()||win.webContents.getURL()!==aiUrl)return json({error:'Open Offline AI first'},403);
      try{
        if(u.pathname==='/windows/ai/status'&&req.method==='GET'){
          const model=await models.get();return json({token:aiToken,model:model?{name:model.name,size:model.size,available:model.available,portable:model.portable}:null,zims:zims.items.map(x=>({id:x.id,name:path.basename(x.file),available:fs.existsSync(zims.original(x))})),pdfs:linked.items.map(x=>({id:x.id,name:path.basename(x.file),available:fs.existsSync(linked.original(x))}))});
        }
        if(u.pathname==='/windows/ai/references'&&req.method==='GET')return json(await getSources(u.searchParams.get('q')||'',u.searchParams.get('profile')||'balanced',u.searchParams.get('source')||'guide',Number(u.searchParams.get('startPage')||'1')));
        if(req.method!=='POST'||req.headers.get('X-LL-Token')!==aiToken)return json({error:'Forbidden'},403);
        if(u.pathname==='/windows/ai/stop'){stopAI();return json({ok:true});}
        if(u.pathname==='/windows/ai/ask'){
          const text=await req.text();if(text.length>8000)return json({error:'Request too long'},400);
          const b=JSON.parse(text);if(typeof b.question!=='string'||b.question.length>1800||!b.question.trim()||!['battery','balanced','performance'].includes(b.profile))return json({error:'Invalid question or profile'},400);
          const {sources,coverage}=await getSources(b.question,b.profile,b.source||'guide',b.startPage??1);if(!sources.length)return json({error:'No matching reference passages. '+(coverage||'Try different search terms or another source.')},400);
          const started=performance.now(),answer=await ai.ask(b.question,b.profile,sources);
          return json({answer,sources,coverage,generationMs:Math.round(performance.now()-started)});
        }
        return json({error:'Unknown AI request'},404);
      }catch(e){return json({error:String(e.message||e).slice(0,240)},400);}
    }
    const mapMatch=/^\/windows\/map-bytes\/([a-f0-9-]{36})$/.exec(u.pathname);
    if(isLocal(req.url)&&mapMatch)return linkedMaps.serve(mapMatch[1],req);
    const match=/^\/linked-pdf\/([a-f0-9-]{36})\.pdf$/.exec(u.pathname);
    if(isLocal(req.url)&&match)return linked.serve(match[1],req);
    return serve(root,req);
  });
  let libraryBusy=false,reader=null,readerStarting=false,closing=false;
  function closeReader(){
    if(reader){const active=reader;reader=null;active.engine.stop();if(!active.window.isDestroyed())active.window.destroy();}
  }
  app.on('before-quit',()=>{closing=true;closeReader();stopAI();});
  async function openZim(id,article=null){
    if(article!==null&&!articlePath(article))return;
    if(readerStarting||closing||libraryBusy)return;
    const item=zims.items.find(x=>x.id===id);
    if(!item)return;
    readerStarting=true;closeReader();
    let engine=null,window=null;
    try{
      engine=await startReader(await resolveEngine(process.resourcesPath),zims.original(item));
      if(closing||win.isDestroyed()){engine.stop();return;}
      const isolated=session.fromPartition('ll-zim-'+require('node:crypto').randomUUID(),{cache:false});
      await isolated.setProxy({mode:'direct'});
      isolated.webRequest.onBeforeRequest((d,cb)=>cb({cancel:!['GET','HEAD'].includes(d.method)||!allowed(d.url,engine.base,!['mainFrame','subFrame'].includes(d.resourceType))}));
      isolated.setPermissionRequestHandler((_wc,_p,cb)=>cb(false));
      isolated.setPermissionCheckHandler(()=>false);
      isolated.on('will-download',(_e,d)=>d.cancel());
      window=new BrowserWindow({title:'Last Light — Kiwix',parent:win,width:1100,height:800,backgroundColor:'#101815',webPreferences:{session:isolated,nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,webviewTag:false}});
      reader={engine,window};
      const wc=window.webContents;
      wc.setWindowOpenHandler(()=>({action:'deny'}));
      const guard=(e,url)=>{if(!allowed(typeof url==='string'?url:(url?.url||e.url),engine.base))e.preventDefault();};
      wc.on('will-navigate',guard);wc.on('will-redirect',guard);wc.on('will-frame-navigate',guard);
      wc.on('will-attach-webview',e=>e.preventDefault());
      window.setMenu(Menu.buildFromTemplate([{label:'Reader',submenu:[{label:'Back',accelerator:'Alt+Left',click:()=>{if(wc.navigationHistory.canGoBack())wc.navigationHistory.goBack();}},{label:'Forward',accelerator:'Alt+Right',click:()=>{if(wc.navigationHistory.canGoForward())wc.navigationHistory.goForward();}},{label:'Library',accelerator:'Alt+Home',click:()=>wc.loadURL(engine.base).catch(()=>{})},{label:'Close reader',accelerator:'Ctrl+W',click:()=>window.close()}]},{label:'View',submenu:[{role:'reload'},{role:'zoomIn'},{role:'zoomOut'},{role:'resetZoom'},{role:'togglefullscreen'}]}]));
      window.on('closed',()=>{engine.stop();if(reader?.window===window)reader=null;});
      engine.child.once('exit',()=>{if(!window.isDestroyed())window.close();});
      await window.loadURL(article?new URL(article,engine.base).href:engine.base);
    }catch(e){if(engine)engine.stop();if(window&&!window.isDestroyed())window.destroy();if(smoke)throw e;if(!closing&&!win.isDestroyed())await dialog.showMessageBox(win,{type:'error',message:'Unable to open Kiwix archive',detail:e.message});}
    finally{readerStarting=false;}
  }
  async function storageSnapshot(){
    await win.loadURL(backupUrl);
    if(win.webContents.getURL()!==backupUrl)throw Error('Backup page was interrupted.');
    return win.webContents.executeJavaScript("Array.from({length:localStorage.length},(_,i)=>{const k=localStorage.key(i);return [k,localStorage.getItem(k)];})");
  }
  async function restoreStorage(entries){
    if(win.webContents.getURL()!==backupUrl)await win.loadURL(backupUrl);
    if(win.webContents.getURL()!==backupUrl)throw Error('Recovery page was interrupted.');
    // Data is JSON encoded, not executed as imported JavaScript. Restore only
    // the desktop origin's localStorage; leave IndexedDB and caches alone.
    await win.webContents.executeJavaScript("(()=>{const incoming="+JSON.stringify(entries)+",old=Array.from({length:localStorage.length},(_,i)=>{const k=localStorage.key(i);return [k,localStorage.getItem(k)];});try{localStorage.clear();for(const [k,v] of incoming)localStorage.setItem(k,v);}catch(e){localStorage.clear();for(const [k,v] of old)localStorage.setItem(k,v);throw e;}})()");
    ses.flushStorageData();
  }
  async function restoreSnapshot(incoming,previous){
    // The old state is saved before any current data is changed.
    const safetyCopy=backup.stageRestore(data,incoming,previous);
    const catalogs=backup.applyCatalogs(data,incoming);
    linked.items=catalogs.pdfs;zims.items=catalogs.zims;linkedMaps.items=catalogs.maps;
    await restoreStorage(incoming.payload.storage);
    backup.finishRestore(data);return safetyCopy;
  }
  async function backupAction(restore=false){
    if(libraryBusy||retrieval||ai.busy||ai.active||readerStarting){
      await dialog.showMessageBox(win,{message:'Finish or stop the current operation before making or restoring a backup.'});return;
    }
    libraryBusy=true;
    let menuDisabled=false,restoring=false;
    try{
      if(!restore){
        const pick=await dialog.showSaveDialog(win,{title:'Export Last Light configuration backup',defaultPath:path.join(app.getPath('documents'),'Last-Light-'+new Date().toISOString().slice(0,10)+'.llbackup.json'),filters:[{name:'Last Light backup',extensions:['json']}]});
        if(pick.canceled)return;
        let file=pick.filePath;if(!file.toLowerCase().endsWith('.llbackup.json'))file=file.replace(/\.json$/i,'')+'.llbackup.json';
        const current=backup.capture(data,await storageSnapshot());
        backup.saveBackup(file,current);
        await dialog.showMessageBox(win,{type:'info',message:'Configuration backup saved',detail:'Keep this file private. It contains local settings and file paths, not the original PDF, ZIM, map or GGUF files. Keep those and the closed Data folder backed up separately.'});
      }else{
        const pick=await dialog.showOpenDialog(win,{title:'Restore Last Light configuration',properties:['openFile'],filters:[{name:'Last Light backup',extensions:['json']}]});
        if(pick.canceled)return;
        const incoming=backup.readBackup(pick.filePaths[0]),info=backup.summary(incoming);
        const confirm=await dialog.showMessageBox(win,{type:'warning',buttons:['Cancel','Restore configuration'],defaultId:0,cancelId:0,message:'Replace current configuration?',detail:'Backup: '+info.createdAt+'\n'+info.pdfs+' PDFs, '+info.zims+' ZIMs, '+info.maps+' maps, '+(info.model?'1':'0')+' AI model link and '+info.settings+' saved settings.\n\nYour current configuration will be backed up automatically. Originals and browser-saved PDF copies are not deleted. Only use a backup you trust; it can contain private information and local file paths.'});
        if(confirm.response!==1)return;
        closeReader();
        win.setMenu(null);menuDisabled=true;
        const previous=backup.capture(data,await storageSnapshot());
        restoring=true;
        const recovery=await restoreSnapshot(incoming,previous);
        restoring=false;
        await dialog.showMessageBox(win,{type:'info',message:'Configuration restored',detail:'Previous configuration saved to '+recovery+'\nReconnect any external drives. Relative links work when the original files retain the same folder layout.'});
      }
      await win.loadURL(home);
    }catch(e){
      if(restoring&&fs.existsSync(path.join(data,'backup-pending.json'))){
        await dialog.showMessageBox(win,{type:'error',message:'Recovery is pending',detail:e.message+'\nYour previous configuration is in Data/Recovery. Close and restart Last Light to resume the journal; keep both backup files.'});
        app.quit();return;
      }
      await dialog.showMessageBox(win,{type:'error',message:restore?'Unable to restore configuration':'Unable to export configuration',detail:e.message});
    }finally{if(menuDisabled&&win&&!win.isDestroyed())win.setMenu(Menu.getApplicationMenu());libraryBusy=false;}
  }
  async function chooseModel(unlink=false){
    if(libraryBusy||ai.busy||retrieval)return;libraryBusy=true;
    try{
      if(unlink){
        const result=await dialog.showMessageBox(win,{type:'warning',buttons:['Cancel','Unlink'],defaultId:0,cancelId:0,message:'Unlink saved AI model?',detail:'The original GGUF is not deleted.'});
        if(result.response!==1)return;await models.clear();
      }else{
        const result=await dialog.showOpenDialog(win,{properties:['openFile'],filters:[{name:'GGUF instruction model',extensions:['gguf']}]});
        if(result.canceled)return;await models.select(result.filePaths[0]);
      }
      await win.loadURL(aiUrl);
    }catch(e){await dialog.showMessageBox(win,{type:'error',message:'Unable to change AI model',detail:e.message});}finally{libraryBusy=false;}
  }
  async function linkMaps(folder){
    if(libraryBusy)return;libraryBusy=true;
    try{
      const pick=await dialog.showOpenDialog(win,folder?{properties:['openDirectory']}:{properties:['openFile','multiSelections'],filters:[{name:'PMTiles maps',extensions:['pmtiles']}]});
      if(pick.canceled)return;
      const scan=folder?await scanMaps(pick.filePaths[0]):{files:pick.filePaths,skipped:0,truncated:false};
      const result=await linkedMaps.link(scan.files);
      await win.loadURL(mapsUrl);
      await dialog.showMessageBox(win,{type:'info',message:result.added+' map(s) linked; '+result.skipped+' invalid or unreadable.',detail:(folder?'Subfolders included. '+scan.skipped+' unreadable folders. '+(scan.truncated?'Scan limit reached. ':''):'')+'Original files are unchanged.'});
    }catch(e){await dialog.showMessageBox(win,{type:'error',message:'Unable to link maps',detail:e.message});}finally{libraryBusy=false;}
  }
  async function unlinkMap(){
    if(libraryBusy)return;libraryBusy=true;
    try{
      const current=new URL(win.webContents.getURL());
      if(!isLocal(current.href)||current.pathname!=='/maps.html'){await dialog.showMessageBox(win,{message:'Open Offline Maps and select a saved map first.'});return;}
      const id=await win.webContents.executeJavaScript("document.querySelector('#windows-map-select')?.value");
      const item=linkedMaps.items.find(x=>x.id===id);
      if(!item){await dialog.showMessageBox(win,{message:'Select a saved map first.'});return;}
      const r=await dialog.showMessageBox(win,{type:'warning',buttons:['Cancel','Unlink'],defaultId:0,cancelId:0,message:'Unlink '+path.basename(item.file)+'?',detail:'The original map will not be deleted.'});
      if(r.response===1){linkedMaps.unlink(item.id);await win.loadURL(mapsUrl);}
    }catch(e){await dialog.showMessageBox(win,{type:'error',message:'Unable to unlink map',detail:e.message});}finally{libraryBusy=false;}
  }
  async function linkPdfs(folder){
    if(libraryBusy)return;
    libraryBusy=true;
    try{
      const picked=await dialog.showOpenDialog(win,folder?{properties:['openDirectory']}:{properties:['openFile','multiSelections'],filters:[{name:'PDF documents',extensions:['pdf']}]});
      if(picked.canceled)return;
      const scan=folder?await scanPdfs(picked.filePaths[0]):{files:picked.filePaths,skipped:0,truncated:false};
      const result=await linked.link(scan.files);
      await win.loadURL(libraryUrl);
      await dialog.showMessageBox(win,{type:'info',message:result.added+' PDF(s) linked; '+result.skipped+' unreadable or invalid. Existing links are retained.',detail:(folder?'Subfolders included; '+scan.skipped+' unreadable folders. '+(scan.truncated?'Scan limit reached; select smaller folders for remaining files. ':''):'')+'Original files were not copied or moved.'});
    }catch(e){await dialog.showMessageBox(win,{type:'error',message:'Unable to link PDFs',detail:e.message});}finally{libraryBusy=false;}
  }
  async function linkZims(folder){
    if(libraryBusy)return;
    libraryBusy=true;
    try{
      const picked=await dialog.showOpenDialog(win,folder?{properties:['openDirectory']}:{properties:['openFile','multiSelections'],filters:[{name:'ZIM archives',extensions:['zim']}]});
      if(picked.canceled)return;
      const scan=folder?await scanZims(picked.filePaths[0]):{files:picked.filePaths,skipped:0,truncated:false};
      const result=await zims.link(scan.files);
      await win.loadURL(zimUrl);
      await dialog.showMessageBox(win,{type:'info',message:result.added+' ZIM(s) linked; '+result.skipped+' unreadable or invalid.',detail:(folder?'Subfolders included; '+scan.skipped+' unreadable folders. '+(scan.truncated?'Scan limit reached; select smaller folders for remaining files. ':''):'')+'Originals were not copied or moved. Select an archive in the catalog to open the reader using the included portable engine.'});
    }catch(e){await dialog.showMessageBox(win,{type:'error',message:'Unable to link ZIM archives',detail:e.message});}finally{libraryBusy=false;}
  }
  async function clearZims(){
    if(libraryBusy)return;
    libraryBusy=true;
    try{
      const r=await dialog.showMessageBox(win,{type:'warning',buttons:['Cancel','Clear links'],defaultId:0,cancelId:0,message:'Remove all saved ZIM links?',detail:'Original ZIM files will not be changed or deleted.'});
      if(r.response===1){zims.clear();await win.loadURL(zimUrl);}
    }catch(e){await dialog.showMessageBox(win,{type:'error',message:'Unable to clear ZIM links',detail:e.message});}finally{libraryBusy=false;}
  }
  async function unlinkCurrent(){
    if(libraryBusy)return;
    const u=new URL(win.webContents.getURL());
    const item=isLocal(u.href)&&u.pathname==='/pdfs/reader.html'&&linked.items.find(x=>x.id===u.searchParams.get('linked'));
    if(!item){await dialog.showMessageBox(win,{message:'Open a linked PDF first.'});return;}
    libraryBusy=true;
    try{const r=await dialog.showMessageBox(win,{type:'warning',buttons:['Cancel','Unlink'],defaultId:0,cancelId:0,message:'Unlink '+path.basename(item.file)+'?',detail:'The original file will not be deleted.'});if(r.response===1){linked.unlink(item.id);await win.loadURL(libraryUrl);}}catch(e){await dialog.showMessageBox(win,{type:'error',message:'Unable to unlink PDF',detail:e.message});}finally{libraryBusy=false;}
  }
  async function clearLinks(){
    if(libraryBusy)return;
    libraryBusy=true;
    try{
    const result=await dialog.showMessageBox(win,{type:'warning',buttons:['Cancel','Clear links'],defaultId:0,cancelId:0,message:'Remove all saved PDF links?',detail:'Original PDFs will not be changed or deleted.'});
    if(result.response===1){try{linked.clear();await win.loadURL(libraryUrl);}catch(e){await dialog.showMessageBox(win,{type:'error',message:'Unable to clear links',detail:e.message});}}
    }finally{libraryBusy=false;}
  }
  ses.webRequest.onBeforeRequest((d,cb)=>cb({cancel:!isLocal(d.url)&&!/^blob:lastlight:\/\/desktop\/|^data:/.test(d.url)}));
  ses.setPermissionRequestHandler((_wc,_permission,cb)=>cb(false));
  ses.setPermissionCheckHandler(()=>false);
  ses.on('will-download',(_e,item)=>item.cancel());
  app.on('web-contents-created',(_e,wc)=>{
    if(wc.session!==ses)return;
    wc.setWindowOpenHandler(()=>({action:'deny'}));
    wc.on('will-navigate',(e,url)=>{if(!isLocal(url))e.preventDefault();});
    wc.on('will-redirect',(e,url)=>{if(!isLocal(url))e.preventDefault();});
    wc.on('will-attach-webview',e=>e.preventDefault());
  });
  win=new BrowserWindow({title:'Last Light Survival — Windows 1.0.0',width:1200,height:800,minWidth:420,minHeight:380,show:!smoke,backgroundColor:'#101815',webPreferences:{nodeIntegration:false,contextIsolation:true,sandbox:true,webSecurity:true,allowRunningInsecureContent:false,webviewTag:false}});
  win.webContents.on('will-navigate',(e,url)=>{
    try{const u=new URL(typeof url==='string'?url:(url?.url||e.url)),current=new URL(win.webContents.getURL());
      if(isLocal(u.href)&&['/windows/select-model','/windows/unlink-model'].includes(u.pathname)){
        e.preventDefault();if(current.href===aiUrl)void chooseModel(u.pathname.endsWith('unlink-model'));return;
      }
      if(isLocal(u.href)&&u.pathname==='/open-zim.html'){
        e.preventDefault();
        if(isLocal(current.href)&&current.pathname==='/zim-library.html')void openZim(u.searchParams.get('id'));
        else if(current.href===aiUrl&&articlePath(u.searchParams.get('article')))void openZim(u.searchParams.get('id'),u.searchParams.get('article'));
      }
    }catch{}
  });
  win.webContents.on('did-start-navigation',(_e,url,_inPlace,isMainFrame)=>{if(isMainFrame&&url!==aiUrl)stopAI();});
  win.on('closed',()=>{closing=true;closeReader();stopAI();});
  Menu.setApplicationMenu(Menu.buildFromTemplate([{label:'Last Light',submenu:[{label:'Home',accelerator:'Alt+Home',click:()=>win.loadURL(home)},{label:'Open PDF reader',accelerator:'Ctrl+O',click:()=>win.loadURL('lastlight://desktop/pdfs/reader.html')},{label:'Linked PDF library',accelerator:'Ctrl+Shift+L',click:()=>win.loadURL(libraryUrl)},{label:'Link PDFs…',click:()=>linkPdfs(false)},{label:'Link PDF folder…',click:()=>linkPdfs(true)},{label:'Unlink current PDF…',click:()=>unlinkCurrent()},{label:'Clear PDF links…',click:()=>clearLinks()},{type:'separator'},{label:'Kiwix / ZIM catalog',accelerator:'Ctrl+Shift+K',click:()=>win.loadURL(zimUrl)},{label:'Link ZIM archives…',click:()=>linkZims(false)},{label:'Link ZIM folder…',click:()=>linkZims(true)},{label:'Clear ZIM links…',click:()=>clearZims()},{type:'separator'},{label:'Offline AI',accelerator:'Ctrl+Shift+A',click:()=>win.loadURL(aiUrl)},{label:'Choose AI model…',click:()=>chooseModel(false)},{type:'separator'},{label:'Offline maps',accelerator:'Ctrl+Shift+M',click:()=>win.loadURL(mapsUrl)},{label:'Link map files…',click:()=>linkMaps(false)},{label:'Link map folder…',click:()=>linkMaps(true)},{label:'Unlink selected map…',click:()=>unlinkMap()},{type:'separator'},{label:'Backup and recovery',submenu:[{label:'Export configuration backup…',click:()=>backupAction(false)},{label:'Restore configuration backup…',click:()=>backupAction(true)}]},{type:'separator'},{role:'quit'}]},{label:'View',submenu:[{role:'reload'},{role:'resetZoom'},{role:'zoomIn'},{role:'zoomOut'},{role:'togglefullscreen'}]}]));
  if(pendingBoot){
    await restoreStorage(pendingBoot.payload.storage);
    backup.finishRestore(data);
    if(!smoke)await dialog.showMessageBox(win,{type:'info',message:'Interrupted configuration recovery completed',detail:'Your previous configuration remains in Data/Recovery.'});
  }
  await win.loadURL(home);
  if(!smoke)return;
  await waitFor("document.querySelector('#windows-preview-notice') && typeof window.guideSearch==='function'");
  assert.equal(await win.webContents.executeJavaScript("typeof require==='undefined' && typeof process==='undefined'"),true,'renderer isolation');
  assert.equal(await win.webContents.executeJavaScript("document.querySelector('#personal-home').hidden===false"),true,'personal home');
  assert.equal(await win.webContents.executeJavaScript("document.querySelector('#personal-home p').textContent.includes('Windows 1.0.0') && ['linked-library.html','zim-library.html','windows-ai.html','windows-backup.html'].every(h=>!!document.querySelector('#personal-home a[href='+JSON.stringify(h)+']'))"),true,'Windows 1.0.0 home shortcuts');
  assert.equal(await win.webContents.executeJavaScript("fetch('search/search-index.json').then(r=>r.ok)"),true,'local JSON fetch');
  assert.equal(await win.webContents.executeJavaScript("fetch('https://example.com/').then(()=>false,()=>true)"),true,'remote request blocked');
  assert.equal(await win.webContents.executeJavaScript("fetch('lastlight://desktop/%2e%2e%2fpackage.json').then(r=>!r.ok,()=>true)"),true,'path traversal blocked');
  await win.loadURL('lastlight://desktop/quick-reference.html');
  await waitFor("document.querySelector('h1')?.textContent.length>0");
  await waitFor("!!document.querySelector('#print-emergency-card')");
  assert.equal(await win.webContents.executeJavaScript("(()=>{let called=false;window.print=()=>{called=true};document.querySelector('#print-emergency-card').click();return called})()"),true,'print fallback');
  await win.loadURL('lastlight://desktop/skills.html');
  await waitFor("typeof SKILLS!=='undefined' && typeof window.skillsOpen==='function'");
  assert.equal(await win.webContents.executeJavaScript("SKILLS.reduce((n,s)=>n+s.steps.filter(st=>st.svg&&s.steps.filter(x=>x.svg===st.svg).length===1).length,0)"),196,'shared illustrations');
  await win.webContents.executeJavaScript("window.skillsOpen('2.1');window.skillsStepNav(1)");
  await waitFor("!!document.querySelector('#sm-body .sm-svg-wrap svg')");
  await win.loadURL('lastlight://desktop/pdfs/reader.html');
  await waitFor("!!document.querySelector('#pdf-file')");
  const testText='BT /F1 12 Tf 10 150 Td (Cedar lantern reference marker.) Tj ET';
  let pdf='%PDF-1.4\n',offsets=[0];
  const objects=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] /Contents 5 0 R >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 200] /Resources << /Font << /F1 7 0 R >> >> /Contents 6 0 R >>','<< /Length 15 >>\nstream\n0 0 50 50 re f\nendstream','<< /Length '+Buffer.byteLength(testText)+' >>\nstream\n'+testText+'\nendstream','<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  objects.forEach((v,i)=>{offsets.push(Buffer.byteLength(pdf));pdf+=(i+1)+' 0 obj\n'+v+'\nendobj\n';});const x=Buffer.byteLength(pdf);pdf+='xref\n0 '+offsets.length+'\n0000000000 65535 f \n'+offsets.slice(1).map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+x+'\n%%EOF\n';
  await win.webContents.executeJavaScript("(()=>{const f=document.querySelector('#pdf-file'),dt=new DataTransfer();dt.items.add(new File(["+JSON.stringify(pdf)+"],'smoke.pdf',{type:'application/pdf'}));f.files=dt.files;f.dispatchEvent(new Event('change',{bubbles:true}));})()");
  await waitFor("document.querySelector('#reader-status')?.textContent.startsWith('Page 1 of 2') && !!document.querySelector('.pdf-page[data-page=\"1\"] canvas')");
  await win.webContents.executeJavaScript("document.querySelector('#next').click()");
  await waitFor("document.querySelector('#reader-status')?.textContent.startsWith('Page 2 of 2')");
  await win.webContents.executeJavaScript("document.querySelector('#menu-toggle').click()");
  await waitFor("!document.querySelector('#reader-menu').hidden");
  for(const [mode,cls] of [['dark','pdf-dark'],['night','pdf-night'],['original','pdf-light']]){
    await win.webContents.executeJavaScript("document.querySelector('[data-pdf-theme="+mode+"]').click()");
    assert.equal(await win.webContents.executeJavaScript("document.body.classList.contains("+JSON.stringify(cls)+")"),true,'PDF theme '+mode);
  }
  const linkedFile=path.join(data,'linked-smoke.pdf');
  fs.writeFileSync(linkedFile,pdf);
  assert.equal((await linked.link([linkedFile])).added,1,'link PDF');
  const reopened=new LinkedPdfs(data);assert.equal(reopened.items.length,1,'persistent linked catalog');
  await win.loadURL(libraryUrl+'?q=nonexistent');
  await waitFor("document.body.textContent.includes('0 of 1 linked PDF(s)')");
  await win.loadURL(libraryUrl+'?q=linked-smoke');
  await waitFor("!!document.querySelector('a[href*=\"?linked=\"]')");
  await win.webContents.executeJavaScript("document.querySelector('a[href*=\"?linked=\"]').click()");
  await waitFor("document.querySelector('#reader-status')?.textContent.startsWith('Page 1 of 2') && !!document.querySelector('.pdf-page[data-page=\"1\"] canvas')");
  await win.webContents.executeJavaScript("document.querySelector('#next').click()");
  await waitFor("document.querySelector('#reader-status')?.textContent.startsWith('Page 2 of 2')");
  const zimFile=path.join(data,'wikimed-smoke.zim'),zimHeader=Buffer.alloc(80);
  zimHeader.writeUInt32LE(0x044d495a);fs.writeFileSync(zimFile,zimHeader);
  assert.equal((await zims.link([zimFile])).added,1,'link ZIM');
  assert.equal(new LinkedZims(data).items.length,1,'persistent ZIM catalog');
  await win.loadURL(zimUrl+'?q=wikimed');
  await waitFor("document.body.textContent.includes('1 of 1 linked ZIM(s)') && document.body.textContent.includes('wikimed-smoke.zim') && !!document.querySelector('a[href*=open-zim]')");
  await win.loadURL(zimUrl+'?q=absent');
  await waitFor("document.body.textContent.includes('0 of 1 linked ZIM(s)')");
  // Exercise the actual bundled engine and renderer with a generated indexed ZIM.
  const fixture=process.env.LL_ZIM_FIXTURE;
  assert(fixture&&fs.existsSync(fixture),'real ZIM fixture required');
  assert.equal((await zims.link([fixture])).added,1,'link real archive');
  const fixtureItem=zims.items.find(x=>path.basename(x.file)==='lastlight-test.zim');
  assert(fixtureItem,'real archive catalog item');
  await openZim(fixtureItem.id);
  assert(reader,'Kiwix reader window created');
  const active=reader,readerWc=active.window.webContents;
  const catalogResponse=await fetch(active.engine.base+'catalog/v2/entries');
  assert(catalogResponse.ok&&(await catalogResponse.text()).includes('Last Light test archive'),'real OPDS catalog');
  await readerWc.loadURL(active.engine.base+'content/lastlight-test/home');
  assert.equal(await readerWc.executeJavaScript("document.querySelector('#fixture')?.textContent"),'Last Light real ZIM fixture','actual ZIM HTML rendered');
  assert.equal(await readerWc.executeJavaScript("typeof require==='undefined' && typeof process==='undefined'"),true,'ZIM renderer isolation');
  assert.equal(await readerWc.executeJavaScript("fetch('https://example.com/').then(()=>false,()=>true)"),true,'ZIM external request blocked');
  await readerWc.executeJavaScript("document.querySelector('#next-article').click()");
  const deadline=Date.now()+12000;
  let second=false;
  while(Date.now()<deadline){try{second=await readerWc.executeJavaScript("!!document.querySelector('#second')");}catch{}if(second)break;await new Promise(r=>setTimeout(r,150));}
  assert(second,'actual ZIM article navigation');
  const searchResponse=await fetch(active.engine.base+'search?books.name=lastlight-test&pattern=orchard');
  const searchText=await searchResponse.text();
  assert(searchResponse.ok&&searchText.includes('Portable reference test'),'actual ZIM full-text search');
  const stopped=new Promise(resolve=>active.engine.child.once('close',resolve));
  closeReader();
  await Promise.race([stopped,new Promise((_,reject)=>setTimeout(()=>reject(Error('Kiwix process did not stop')),8000))]);
  record('PASS: bundled Kiwix engine, indexed ZIM rendering, internal article navigation, full-text search and shutdown');
  await win.loadURL('lastlight://desktop/maps.html');
  await waitFor("!document.querySelector('#windows-map-panel').hidden && document.querySelector('#map-status').textContent.includes('Choose a local')");
  assert.equal(await win.webContents.executeJavaScript("document.querySelector('#btn-locate').hidden && document.querySelector('#btn-add-region').hidden"),true,'unsupported map controls hidden');
  const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6GQAAAAASUVORK5CYII=','base64');
  const directory=Buffer.from([1,0,1,pixel.length,1]),meta=Buffer.from('{}'),hdr=Buffer.alloc(127);
  hdr.write('PMTiles');hdr[7]=3;
  const tileOffset=127+directory.length+meta.length;
  for(const [pos,value] of [[8,127],[16,directory.length],[24,127+directory.length],[32,meta.length],[40,tileOffset],[48,0],[56,tileOffset],[64,pixel.length],[72,1],[80,1],[88,1]])hdr.writeBigUInt64LE(BigInt(value),pos);
  hdr[96]=1;hdr[97]=1;hdr[98]=1;hdr[99]=2;
  for(const [pos,value] of [[102,-1800000000],[106,-850000000],[110,1800000000],[114,850000000]])hdr.writeInt32LE(value,pos);
  async function selectMap(bytes,name){
    await win.webContents.executeJavaScript("(()=>{const f=document.querySelector('#windows-map-file'),dt=new DataTransfer();dt.items.add(new File([new Uint8Array("+JSON.stringify(Array.from(bytes))+")],"+JSON.stringify(name)+"));f.files=dt.files;f.dispatchEvent(new Event('change',{bubbles:true}));})()");
  }
  await selectMap(Buffer.from('invalid'),'bad.pmtiles');
  await waitFor("document.querySelector('#map-status').textContent.includes('Unable to open map')");
  await selectMap(Buffer.concat([hdr,directory,meta,pixel]),'raster.pmtiles');
  await waitFor("document.querySelector('#map-status').textContent.includes('raster.pmtiles · raster map') && !!document.querySelector('.leaflet-tile-loaded')");
  await win.webContents.executeJavaScript("document.querySelector('#windows-map-close').click()");
  await waitFor("document.querySelector('#map-status').textContent.includes('Map closed') && !document.querySelector('.leaflet-tile-loaded')");
  const mapFile=path.join(data,'linked-raster.pmtiles'),secondMap=path.join(data,'second-raster.pmtiles');
  fs.writeFileSync(mapFile,Buffer.concat([hdr,directory,meta,pixel]));fs.copyFileSync(mapFile,secondMap);
  assert.equal((await linkedMaps.link([mapFile,secondMap])).added,2,'persist two maps');
  assert.equal(new LinkedMaps(data).items.length,2,'reload saved map catalog');
  await win.loadURL(mapsUrl);
  await waitFor("document.querySelector('#windows-map-select').options.length===3 && document.querySelector('#map-status').textContent.includes('linked-raster.pmtiles · raster map') && !!document.querySelector('.leaflet-tile-loaded')");
  await win.webContents.executeJavaScript("(()=>{const s=document.querySelector('#windows-map-select');s.selectedIndex=2;s.dispatchEvent(new Event('change'));})()");
  await waitFor("document.querySelector('#map-status').textContent.includes('second-raster.pmtiles · raster map') && !!document.querySelector('.leaflet-tile-loaded')");
  await win.loadURL(home);await win.loadURL(mapsUrl);
  await waitFor("document.querySelector('#map-status').textContent.includes('second-raster.pmtiles · raster map') && !!document.querySelector('.leaflet-tile-loaded')");
  record('PASS: saved maps catalog, multiple archives and selected map restored');
  await win.loadURL(aiUrl);
  await waitFor("document.querySelector('#model').textContent==='No model selected'");
  assert.equal(await win.webContents.executeJavaScript("document.querySelector('#ask').disabled"),true,'no model no generation');
  await win.webContents.executeJavaScript("document.querySelector('#question').value='water storage';document.querySelector('#search').click()");
  await waitFor("!!document.querySelector('#refs a') && !!document.querySelector('#refs .excerpt')");
  assert.equal(await win.webContents.executeJavaScript("document.querySelector('#refs .excerpt').textContent.length>24"),true,'guide excerpt displayed');
  await win.webContents.executeJavaScript("document.querySelector('#source').value="+JSON.stringify(fixtureItem.id)+";document.querySelector('#question').value='orchard';document.querySelector('#search').click()");
  await waitFor("!!document.querySelector('#refs a[href*=open-zim]') && document.querySelector('#refs .excerpt')?.textContent.toLowerCase().includes('orchard')",45000);
  await win.webContents.executeJavaScript("document.querySelector('#refs a').click()");
  const linkDeadline=Date.now()+35000;
  while(Date.now()<linkDeadline){if(reader&&!reader.window.isDestroyed()&&await reader.window.webContents.executeJavaScript("!!document.querySelector('#second')").catch(()=>false))break;await new Promise(r=>setTimeout(r,200));}
  assert(reader&&await reader.window.webContents.executeJavaScript("!!document.querySelector('#second')"),'AI source link opens the actual article');
  closeReader();
  record('PASS: Offline AI source selector, actual indexed ZIM excerpts and article link');
  const pdfItem=linked.items.find(x=>path.basename(x.file)==='linked-smoke.pdf');
  assert(pdfItem,'linked PDF fixture');
  // Reset saved reader position first, so this proves the citation sets the page.
  await win.loadURL('lastlight://desktop/pdfs/reader.html?linked='+pdfItem.id+'&page=1');
  await waitFor("document.querySelector('#reader-status')?.textContent.startsWith('Page 1 of 2')");
  await win.loadURL(aiUrl);
  await waitFor("document.querySelector('#model').textContent==='No model selected'");
  await win.webContents.executeJavaScript("document.querySelector('#source').value="+JSON.stringify('pdf:'+pdfItem.id)+";document.querySelector('#source').dispatchEvent(new Event('change'));document.querySelector('#start-page').value='2';document.querySelector('#question').value='cedar lantern';document.querySelector('#search').click()");
  await waitFor("!!document.querySelector('#refs a[href*=linked]') && document.querySelector('#refs .excerpt')?.textContent.includes('Cedar lantern') && document.querySelector('#coverage').textContent.includes('2–2 of 2')",75000);
  await win.webContents.executeJavaScript("document.querySelector('#refs a').click()");
  await waitFor("document.querySelector('#reader-status')?.textContent.startsWith('Page 2 of 2')");
  record('PASS: actual linked PDF text extraction, page-range coverage, reference passage and exact page link');
  // Use a checksum-pinned real instruction GGUF stored in CI runner temp, never in the portable artifact.
  const aiFixture=process.env.LL_AI_FIXTURE;
  assert(aiFixture&&fs.existsSync(aiFixture),'real instruction GGUF fixture required');
  const model=await models.select(aiFixture);assert(model.available,'real GGUF linked');
  await win.loadURL(aiUrl);
  await waitFor("!document.querySelector('#ask').disabled");
  await win.webContents.executeJavaScript("document.querySelector('#profile').value='battery'");
  async function askFixture(source,question,startPage,expectedHref,expectedPassage){
    await win.webContents.executeJavaScript("document.querySelector('#source').value="+JSON.stringify(source)+";document.querySelector('#source').dispatchEvent(new Event('change'));document.querySelector('#question').value="+JSON.stringify(question)+";document.querySelector('#start-page').value="+JSON.stringify(String(startPage))+";document.querySelector('#ask').click()");
    await waitFor("!document.querySelector('#ask').disabled && document.querySelector('#stop').disabled",360000);
    const result=await win.webContents.executeJavaScript("({status:document.querySelector('#status').textContent,answer:document.querySelector('#answer').textContent,sources:[...document.querySelectorAll('#refs a')].map(a=>a.getAttribute('href')),excerpts:document.querySelector('#refs').textContent})");
    assert(result.status.startsWith('Local answer complete'),result.status);
    assert(result.answer.trim().length>0,'real model produced visible text');
    assert(result.sources.some(x=>x.includes(expectedHref)),'source link survives real inference');
    if(expectedPassage)assert(result.excerpts.includes(expectedPassage),'actual source excerpt displayed');
    assert(!ai.active&&!ai.busy,'model process closed after answer');
    record('PASS: actual Windows CPU inference from '+(source==='guide'?'built-in guide':source.startsWith('pdf:')?'linked PDF':'linked ZIM')+'; '+result.status.split('. Check')[0]+'; '+result.answer.length+' visible characters');
  }
  await askFixture('guide','water storage',1,'/sections/',null);
  await askFixture(fixtureItem.id,'orchard',1,'/open-zim.html','Orchard');
  // Cancel a real in-flight process, then generate again from the linked PDF.
  await win.webContents.executeJavaScript("document.querySelector('#source').value='guide';document.querySelector('#question').value='water storage';document.querySelector('#ask').click()");
  const spawnDeadline=Date.now()+20000;
  while(!ai.active&&Date.now()<spawnDeadline)await new Promise(r=>setTimeout(r,20));
  assert(ai.active,'real model process spawned for cancellation');
  const cancelledChild=ai.active.child;
  await win.webContents.executeJavaScript("document.querySelector('#stop').click()");
  await waitFor("!document.querySelector('#ask').disabled && document.querySelector('#stop').disabled",30000);
  assert(!ai.active&&!ai.busy&&(cancelledChild.exitCode!==null||cancelledChild.signalCode!==null),'cancelled engine actually exited');
  assert((await win.webContents.executeJavaScript("document.querySelector('#status').textContent")).includes('Cancelled'),'cancellation shown in UI');
  record('PASS: real model cancellation and process shutdown');
  await askFixture('pdf:'+pdfItem.id,'cedar lantern',2,'/pdfs/reader.html','Cedar lantern');
  await models.clear();assert.equal(await models.get(),null);assert(fs.existsSync(aiFixture),'unlink preserved original GGUF');
  record('PASS: real GGUF inference across all three reference sources, cancellation, restart, and unlink');
  await models.select(aiFixture);
  await win.loadURL(backupUrl);
  await win.webContents.executeJavaScript("localStorage.setItem('ll-backup-smoke','saved marker')");
  const snapshot=backup.capture(data,await storageSnapshot());
  const exported=path.join(data,'smoke.llbackup.json');backup.saveBackup(exported,snapshot);
  const imported=backup.readBackup(exported);
  assert.equal(backup.summary(imported).pdfs,1);assert.equal(backup.summary(imported).zims,2);assert.equal(backup.summary(imported).maps,2);assert(backup.summary(imported).model);
  linked.clear();zims.clear();linkedMaps.clear();await models.clear();
  await win.webContents.executeJavaScript("localStorage.setItem('ll-backup-smoke','changed marker')");
  const old=backup.capture(data,await storageSnapshot());
  const safetyCopy=await restoreSnapshot(imported,old);
  assert(fs.existsSync(safetyCopy)&&!backup.pending(data),'previous config saved and journal completed');
  assert.equal(new LinkedPdfs(data).items.length,1);assert.equal(new LinkedZims(data).items.length,2);assert.equal(new LinkedMaps(data).items.length,2);
  assert((await models.get()).available,'model link restored');
  assert.equal(await win.webContents.executeJavaScript("localStorage.getItem('ll-backup-smoke')"),'saved marker');
  assert(fs.existsSync(linkedFile)&&fs.existsSync(fixture)&&fs.existsSync(mapFile)&&fs.existsSync(aiFixture),'original files unchanged');
  await models.clear();
  record('PASS: configuration backup export, catalog and local setting restore, rollback copy and preservation of original files');


  record('PASS: local Windows shell, isolation, offline navigation, shared artwork, print action, PDF rendering, paging, three reading modes linked PDF reopen, ZIM catalog, and local raster PMTiles');
  app.exit(0);
}).catch(e=>{record('FAIL: '+(e.stack||e));if(!smoke)dialog.showErrorBox('Last Light could not start',String(e.message||e)+'\nKeep your Data folder and backup files. If necessary, extract a fresh Windows build and restore a saved configuration.');app.exit(1);});
app.on('window-all-closed',()=>app.quit());





