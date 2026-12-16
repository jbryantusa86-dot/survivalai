'use strict';
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const path=require('node:path');
const {realPath,realPathSync,samePath,relativeInside}=require('./portable-paths.cjs');
const {randomUUID}=require('node:crypto');
const {Readable}=require('node:stream');
async function checkHeader(h,stat){
 const b=Buffer.alloc(127);
 if(!stat.isFile()||stat.size<127||(await h.read(b,0,127,0)).bytesRead!==127||b.toString('ascii',0,7)!=='PMTiles'||b[7]!==3||![1,2,3,4].includes(b[99]))throw Error('Unsupported PMTiles header');
 return b[99];
}
const validId=id=>/^[a-f0-9-]{36}$/.test(id);
function safeRelative(rel){return typeof rel==='string'&&rel.length>0&&!path.isAbsolute(rel)&&!rel.includes(':')&&!rel.includes('\0')&&rel.split(/[\\/]/).every(p=>p&&p!=='.'&&p!=='..')&&/\.pmtiles$/i.test(rel);}
function inside(root,file){const rel=relativeInside(root,file);return safeRelative(rel)?rel:null;}
async function scanMaps(root,{maxFiles=20000,maxEntries=100000}={}){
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
   else if(e.isFile()&&/\.pmtiles$/i.test(e.name)){if(files.length>=maxFiles){truncated=true;break;}files.push(p);}
  }
  if(truncated)break;
 }
 return {files,skipped,truncated};
}
class LinkedMaps{
 constructor(data){
  this.file=path.join(data,'linked-maps.json');this.items=[];this.portableRoot=realPathSync(path.dirname(data));
  if(fs.existsSync(this.file)){
   const raw=JSON.parse(fs.readFileSync(this.file,'utf8'));
   if(!Array.isArray(raw)||raw.some(x=>!validId(x.id)||typeof x.file!=='string'||!path.isAbsolute(x.file)||!/\.pmtiles$/i.test(x.file)||(x.relative!==undefined&&!safeRelative(x.relative))))throw Error('Invalid linked map catalog; restore linked-maps.json from backup.');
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
    if(!/\.pmtiles$/i.test(file))throw Error('Not map');
    const real=await realPath(file);
    if(!/\.pmtiles$/i.test(real))throw Error('Not map');
    const h=await fsp.open(real,'r');
    try{const stat=await h.stat();await checkHeader(h,stat);}finally{await h.close();}
    if(items.some(x=>samePath(this.original(x),real)))continue;
    const relative=inside(this.portableRoot,real);
    items.push({id:randomUUID(),file:real,...(relative?{relative}:{})});added++;
   }catch{skipped++;}
  }
  if(added)this.save(items);return {added,skipped};
 }
 clear(){this.save([]);}
 unlink(id){const items=this.items.filter(x=>x.id!==id);if(items.length===this.items.length)return false;this.save(items);return true;}
 async list(){
  return Promise.all(this.items.map(async item=>{
   const name=path.basename(item.file);
   try{
    const original=this.original(item),real=await realPath(original);
    if(!samePath(real,original))throw Error('Path changed');
    const h=await fsp.open(real,'r');
    try{const stat=await h.stat();const tileType=await checkHeader(h,stat);return {id:item.id,name,available:true,size:stat.size,tileType,portable:!!item.relative};}finally{await h.close();}
   }catch{return {id:item.id,name,available:false,size:0,portable:!!item.relative};}
  }));
 }
 async serve(id,request){
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  const item=validId(id)&&this.items.find(x=>x.id===id);
  if(!item)return new Response('Unknown linked map',{status:404});
  let h;
  try{
   const original=this.original(item),real=await realPath(original);
   if(!samePath(real,original))throw Error('Original path changed');
   h=await fsp.open(real,'r');const stat=await h.stat(),size=stat.size;
   await checkHeader(h,stat);
   const headers={'Content-Type':'application/octet-stream','Accept-Ranges':'bytes','X-Content-Type-Options':'nosniff','Cache-Control':'no-store','Access-Control-Expose-Headers':'Accept-Ranges, Content-Length, Content-Range'};
   let start=0,end=size-1,code=200;
   const range=request.headers.get('range');
   if(!range&&request.method==='GET'){await h.close();h=null;return new Response('Range required',{status:400});}
   if(range){
    const m=/^bytes=(\d+)-(\d*)$/.exec(range);
    start=m?Number(m[1]):-1;end=m&&m[2]?Math.min(size-1,Number(m[2])):size-1;
    if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=size||end-start+1>8388608){await h.close();h=null;return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+size}});}
    code=206;headers['Content-Range']='bytes '+start+'-'+end+'/'+size;
   }
   headers['Content-Length']=String(end-start+1);
   if(request.method==='HEAD'){await h.close();h=null;return new Response(null,{status:code,headers});}
   const stream=h.createReadStream({start,end,autoClose:true});h=null;
   return new Response(Readable.toWeb(stream),{status:code,headers});
  }catch{if(h)await h.close().catch(()=>{});return new Response('Original map missing or unreadable',{status:404});}
 }
}
module.exports={LinkedMaps,scanMaps};
