'use strict';
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const path=require('node:path');
const {realPath,realPathSync,samePath,relativeInside}=require('./portable-paths.cjs');
const {randomUUID}=require('node:crypto');
const {Readable}=require('node:stream');
const validId=id=>/^[a-f0-9-]{36}$/.test(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function safeRelative(rel){return typeof rel==='string'&&rel.length>0&&!path.isAbsolute(rel)&&!rel.includes(':')&&!rel.includes('\0')&&rel.split(/[\\/]/).every(p=>p&&p!=='.'&&p!=='..')&&/\.pdf$/i.test(rel);}
function inside(root,file){const rel=relativeInside(root,file);return safeRelative(rel)?rel:null;}
async function scanPdfs(root,{maxFiles=20000,maxEntries=100000}={}){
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
   else if(e.isFile()&&/\.pdf$/i.test(e.name)){if(files.length>=maxFiles){truncated=true;break;}files.push(p);}
  }
  if(truncated)break;
 }
 return {files,skipped,truncated};
}
class LinkedPdfs{
 constructor(data){
  this.file=path.join(data,'linked-pdfs.json');this.items=[];this.portableRoot=realPathSync(path.dirname(data));
  if(fs.existsSync(this.file)){
   const raw=JSON.parse(fs.readFileSync(this.file,'utf8'));
   if(!Array.isArray(raw)||raw.some(x=>!validId(x.id)||typeof x.file!=='string'||!path.isAbsolute(x.file)||!/\.pdf$/i.test(x.file)||(x.relative!==undefined&&!safeRelative(x.relative))))throw Error('Invalid linked PDF catalog; restore linked-pdfs.json from backup.');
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
    if(!/\.pdf$/i.test(file))throw Error('Not PDF');
    const real=await realPath(file);
    if(!/\.pdf$/i.test(real))throw Error('Not PDF');
    const h=await fsp.open(real,'r');
    try{const stat=await h.stat();const b=Buffer.alloc(5);if(!stat.isFile()||stat.size<5||(await h.read(b,0,5,0)).bytesRead!==5||b.toString()!=='%PDF-')throw Error('Not PDF');}finally{await h.close();}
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
  const rows=items.map(x=>'<li><a href="/pdfs/reader.html?linked='+x.id+'&amp;name='+encodeURIComponent(path.basename(x.file))+'">'+esc(path.basename(x.file))+'</a> <small>'+ (fs.existsSync(this.original(x))?(x.relative?'Portable link':'Linked'):'Original missing or drive disconnected')+'</small></li>').join('');
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Linked PDF library</title><style>body{font:17px system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1.5rem;background:#101815;color:#ebf0e8}a{color:#aaddb0}li{padding:.65rem 0;border-bottom:1px solid #39463d;overflow-wrap:anywhere}small{color:#bdc7bb;display:block}p{line-height:1.5}</style><h1>Linked PDF library</h1><p><a href="/index.html">Home</a></p><p>Use the Last Light menu to link PDFs or a folder, or unlink the currently open PDF. Folder scans include subfolders. Originals stay where you put them. Reconnect the original drive if a file is unavailable. This list is saved in the portable Data folder.</p><form action="/linked-library.html" method="get"><label for="q">Search PDF filenames</label> <input id="q" name="q" value="'+esc(query)+'" maxlength="200"> <button>Search</button> <a href="/linked-library.html">Reset</a></form><p>'+items.length+' of '+this.items.length+' linked PDF(s)</p><ul>'+rows+'</ul></html>',{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'",'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }
 async serve(id,request){
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  const item=validId(id)&&this.items.find(x=>x.id===id);
  if(!item)return new Response('Unknown linked PDF',{status:404});
  let h;
  try{
   const original=this.original(item),real=await realPath(original);
   if(!samePath(real,original))throw Error('Original path changed');
   h=await fsp.open(real,'r');const stat=await h.stat(),size=stat.size,b=Buffer.alloc(5);
   if(!stat.isFile()||size<5||(await h.read(b,0,5,0)).bytesRead!==5||b.toString()!=='%PDF-')throw Error('Not PDF');
   const headers={'Content-Type':'application/pdf','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Access-Control-Expose-Headers':'Accept-Ranges, Content-Length, Content-Range'};
   let start=0,end=size-1,code=200;
   const range=request.headers.get('range');
   if(range){
    const m=/^bytes=(\d+)-(\d*)$/.exec(range);
    start=m?Number(m[1]):-1;end=m&&m[2]?Math.min(size-1,Number(m[2])):size-1;
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=size){await h.close();h=null;return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});}
    code=206;headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
   }
   headers['Content-Length']=String(end-start+1);
   if(request.method==='HEAD'){await h.close();h=null;return new Response(null,{status:code,headers});}
   const stream=h.createReadStream({start,end,autoClose:true});h=null;
   return new Response(Readable.toWeb(stream),{status:code,headers});
  }catch{if(h)await h.close().catch(()=>{});return new Response('Original PDF missing or unreadable',{status:404});}
 }
}
module.exports={LinkedPdfs,scanPdfs};
