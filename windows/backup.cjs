'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const FORMAT='LastLightWindowsBackup',VERSION=1,MAX=32*1024*1024,STORAGE_MAX=8*1024*1024;
const catalogs={pdfs:['linked-pdfs.json','.pdf'],zims:['linked-zims.json','.zim'],maps:['linked-maps.json','.pmtiles'],model:['ai-model.json','.gguf']};
const pendingName='backup-pending.json';
const plain=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&Object.getPrototypeOf(x)===Object.prototype;
const exact=(x,keys)=>plain(x)&&Object.keys(x).every(k=>keys.includes(k));
const hash=x=>crypto.createHash('sha256').update(JSON.stringify(x),'utf8').digest('hex');
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
function validPath(file,ext,relative=false){
 if(typeof file!=='string'||!file||file.length>4096||/[\x00-\x1f]/.test(file)||!file.toLowerCase().endsWith(ext))return false;
 if(relative)return !path.isAbsolute(file)&&!file.includes(':')&&file.split(/[\\/]/).every(p=>p&&p!=='.'&&p!=='..');
 if(!path.isAbsolute(file))return false;
 // Recovery is local-drive only, not UNC/network shares, device namespaces or alternate streams.
 if(process.platform==='win32'&&!/^[A-Za-z]:[\\/]/.test(file))return false;
 const rest=process.platform==='win32'?file.slice(3):file.slice(1);
 return !rest.includes(':')&&!rest.split(/[\\/]/).some(p=>!p||p==='.'||p==='..');
}
function linkValid(item,ext,model=false){
 return exact(item,model?['file','relative']:['id','file','relative'])&&(model||typeof item.id==='string'&&uuid.test(item.id))&&validPath(item.file,ext)&&
   (item.relative===undefined||validPath(item.relative,ext,true));
}
function validatePayload(p){
 if(!exact(p,['format','version','createdAt','catalogs','storage'])||p.format!==FORMAT||p.version!==VERSION||typeof p.createdAt!=='string'||!Number.isFinite(Date.parse(p.createdAt))||!exact(p.catalogs,Object.keys(catalogs))||!Array.isArray(p.storage))throw Error('Unsupported Last Light backup format.');
 for(const [key,[,ext]] of Object.entries(catalogs)){
  const parsed=p.catalogs[key];
  if(key==='model'){if(parsed!==null&&!linkValid(parsed,ext,true))throw Error('Invalid model link in backup.');continue;}
  if(!Array.isArray(parsed)||parsed.length>50000||parsed.some(x=>!linkValid(x,ext))||new Set(parsed.map(x=>x.id.toLowerCase())).size!==parsed.length)throw Error('Invalid '+key+' links in backup.');
 }
 let size=0;const seen=new Set();
 if(p.storage.length>20000)throw Error('Too many saved settings.');
 for(const e of p.storage){
  if(!Array.isArray(e)||e.length!==2||typeof e[0]!=='string'||typeof e[1]!=='string'||e[0].length>4096||seen.has(e[0]))throw Error('Invalid saved settings.');
  seen.add(e[0]);size+=2*(e[0].length+e[1].length);
  if(size>STORAGE_MAX)throw Error('Saved settings exceed the backup limit. Back up the closed Data folder separately.');
 }
 return p;
}
function makeBackup(catalogValues,storage){
 const payload=validatePayload({format:FORMAT,version:VERSION,createdAt:new Date().toISOString(),catalogs:catalogValues,storage});
 const backup={payload,sha256:hash(payload)};
 if(Buffer.byteLength(JSON.stringify(backup),'utf8')>MAX)throw Error('Configuration backup exceeds 32 MiB.');
 return backup;
}
function parseBackup(text){
 if(typeof text!=='string'||Buffer.byteLength(text,'utf8')>MAX)throw Error('Backup exceeds 32 MiB.');
 let b;try{b=JSON.parse(text);}catch{throw Error('Backup is not valid JSON.');}
 if(!exact(b,['payload','sha256'])||typeof b.sha256!=='string'||!/^[a-f0-9]{64}$/.test(b.sha256)||hash(b.payload)!==b.sha256)throw Error('Backup checksum does not match.');
 validatePayload(b.payload);return b;
}
function readLimited(file){
 const stat=fs.lstatSync(file);if(!stat.isFile()||stat.size>MAX)throw Error('Not a supported backup or catalog file.');
 const buf=fs.readFileSync(file);if(buf.length>MAX)throw Error('File exceeds 32 MiB.');return buf.toString('utf8');
}
function readBackup(file){return parseBackup(readLimited(file));}
function capture(data,storage){
 const values={};
 for(const [key,[file]] of Object.entries(catalogs)){
  try{values[key]=JSON.parse(readLimited(path.join(data,file)));}
  catch(e){if(e.code!=='ENOENT')throw Error('Unable to back up '+file+': '+e.message);values[key]=key==='model'?null:[];}
 }
 return makeBackup(values,storage);
}
function writeExclusive(file,content){
 let fd;
 try{fd=fs.openSync(file,'wx');fs.writeFileSync(fd,content,'utf8');fs.fsyncSync(fd);}
 catch(e){if(fd!==undefined){try{fs.closeSync(fd);}catch{}fd=undefined;try{fs.unlinkSync(file);}catch{}}throw e;}
 finally{if(fd!==undefined)fs.closeSync(fd);}
}
function saveBackup(file,b){
 if(!/\.llbackup\.json$/i.test(file))throw Error('Use a .llbackup.json filename.');
 const text=JSON.stringify(b);parseBackup(text);writeExclusive(file,text);
}
function atomicReplace(file,value){
 const tmp=file+'.'+crypto.randomUUID()+'.tmp';
 writeExclusive(tmp,JSON.stringify(value,null,2));
 try{fs.renameSync(tmp,file);}finally{try{fs.unlinkSync(tmp);}catch(e){if(e.code!=='ENOENT')throw e;}}
}
function pending(data){try{return readBackup(path.join(data,pendingName));}catch(e){if(e.code==='ENOENT')return null;throw e;}}
function stageRestore(data,b,previous){
 const recovery=path.join(data,'Recovery');fs.mkdirSync(recovery,{recursive:true});
 const filename='pre-restore-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomUUID().slice(0,8)+'.llbackup.json',rollback=path.join(recovery,filename);
 saveBackup(rollback,previous);
 const content=JSON.stringify(b);parseBackup(content);writeExclusive(path.join(data,pendingName),content);
 return rollback;
}
function applyCatalogs(data,b){
 const verified=parseBackup(JSON.stringify(b));
 for(const [key,[file]] of Object.entries(catalogs)){
  const dest=path.join(data,file),value=verified.payload.catalogs[key];
  if(key==='model'&&value===null){try{fs.unlinkSync(dest);}catch(e){if(e.code!=='ENOENT')throw e;}}
  else atomicReplace(dest,value);
 }
 return verified.payload.catalogs;
}
function finishRestore(data){fs.unlinkSync(path.join(data,pendingName));}
function summary(b){const p=b.payload;return {pdfs:p.catalogs.pdfs.length,zims:p.catalogs.zims.length,maps:p.catalogs.maps.length,model:!!p.catalogs.model,settings:p.storage.length,createdAt:p.createdAt};}
module.exports={makeBackup,parseBackup,readBackup,saveBackup,capture,pending,stageRestore,applyCatalogs,finishRestore,summary};
