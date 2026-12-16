'use strict';
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const path=require('node:path');
const {realPath,realPathSync,samePath,relativeInside}=require('./portable-paths.cjs');
const {randomUUID}=require('node:crypto');
const validId=id=>/^[a-f0-9-]{36}$/.test(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function safeRelative(rel){return typeof rel==='string'&&rel.length>0&&!path.isAbsolute(rel)&&!rel.includes(':')&&!rel.includes('\0')&&rel.split(/[\\/]/).every(p=>p&&p!=='.'&&p!=='..')&&/\.zim$/i.test(rel);}
function inside(root,file){const rel=relativeInside(root,file);return safeRelative(rel)?rel:null;}
async function scanZims(root,{maxFiles=20000,maxEntries=100000}={}){
 const files=[],stack=[root];let skipped=0,entries=0,truncated=false;
 const seen=new Set();
 while(stack.length){
  const dir=stack.pop();let list;
  try{const real=await realPath(dir);if(seen.has(real))continue;seen.add(real);list=await fsp.readdir(dir,{withFileTypes:true});}catch{skipped++;continue;}
  for(const e of list){
   if(++entries>maxEntries){truncated=true;break;}
   if(e.isSymbolicLink())continue;
   const p=path.join(dir,e.name);
   if(e.isDirectory())stack.push(p);
   else if(e.isFile()&&/\.zim$/i.test(e.name)){if(files.length>=maxFiles){truncated=true;break;}files.push(p);}
  }
  if(truncated)break;
 }
 return {files,skipped,truncated};
}
class LinkedZims{
 constructor(data){
  this.file=path.join(data,'linked-zims.json');this.items=[];this.portableRoot=realPathSync(path.dirname(data));
  if(fs.existsSync(this.file)){
   const raw=JSON.parse(fs.readFileSync(this.file,'utf8'));
   if(!Array.isArray(raw)||raw.some(x=>!validId(x.id)||typeof x.file!=='string'||!path.isAbsolute(x.file)||!/\.zim$/i.test(x.file)||(x.relative!==undefined&&!safeRelative(x.relative))))throw Error('Invalid linked ZIM catalog; restore linked-zims.json from backup.');
   this.items=raw;
  }
 }
 original(item){return item.relative?path.join(this.portableRoot,item.relative):item.file;}
 save(items){
  const tmp=this.file+'.'+randomUUID()+'.tmp';
  try{fs.writeFileSync(tmp,JSON.stringify(items,null,2),{flag:'wx'});fs.renameSync(tmp,this.file);this.items=items;}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
 }
 async link(files){
  const items=this.items.slice();let added=0,skipped=0;
  for(const file of files){
   try{
    if(!/\.zim$/i.test(file))throw Error('Not ZIM');
    const real=await realPath(file);
    if(!/\.zim$/i.test(real))throw Error('Not ZIM');
    const h=await fsp.open(real,'r');
    try{const stat=await h.stat();const b=Buffer.alloc(80);if(!stat.isFile()||stat.size<80||(await h.read(b,0,80,0)).bytesRead!==80||b.readUInt32LE(0)!==0x044d495a)throw Error('Not ZIM');}finally{await h.close();}
    if(items.some(x=>samePath(this.original(x),real)))continue;
    const relative=inside(this.portableRoot,real);
    items.push({id:randomUUID(),file:real,...(relative?{relative}:{})});added++;
   }catch{skipped++;}
  }
  if(added)this.save(items);return {added,skipped};
 }
 clear(){this.save([]);}
 unlink(id){const items=this.items.filter(x=>x.id!==id);if(items.length===this.items.length)return false;this.save(items);return true;}
 html(query=''){
  query=String(query).slice(0,200);
  const words=query.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const items=this.items.filter(x=>words.every(w=>path.basename(x.file).toLowerCase().includes(w))).sort((a,b)=>path.basename(a.file).localeCompare(path.basename(b.file)));
  const rows=items.map(x=>'<li><a href="/open-zim.html?id='+x.id+'">'+esc(path.basename(x.file))+'</a><small>'+ (fs.existsSync(this.original(x))?(x.relative?'Portable link':'Linked'):'Original missing or drive disconnected')+'</small></li>').join('');
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Linked ZIM library</title><style>body{font:17px system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1.5rem;background:#101815;color:#ebf0e8}a{color:#aaddb0}li{padding:.65rem 0;border-bottom:1px solid #39463d;overflow-wrap:anywhere}small{color:#bdc7bb;display:block}p{line-height:1.5}</style><h1>Linked ZIM library</h1><p><a href="/index.html">Home</a></p><p>Use the Last Light menu to link ZIM archives or a folder. Folder scans include subfolders. Originals stay where you put them. Reconnect the original drive if a file is unavailable. This list is saved in the portable Data folder. Select an archive to open the isolated Kiwix reader. The included portable Kiwix engine must be present; header checks do not verify archive integrity.</p><form action="/zim-library.html" method="get"><label for="q">Search ZIM filenames</label> <input id="q" name="q" value="'+esc(query)+'" maxlength="200"> <button>Search</button> <a href="/zim-library.html">Reset</a></form><p>'+items.length+' of '+this.items.length+' linked ZIM(s)</p><ul>'+rows+'</ul></html>',{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'",'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }

}
module.exports={LinkedZims,scanZims};
