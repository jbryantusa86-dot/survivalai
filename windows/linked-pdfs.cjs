'use strict';
const fs=require('node:fs');
const fsp=require('node:fs/promises');
const path=require('node:path');
const {randomUUID}=require('node:crypto');
const {Readable}=require('node:stream');
const validId=id=>/^[a-f0-9-]{36}$/.test(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
class LinkedPdfs{
 constructor(data){
  this.file=path.join(data,'linked-pdfs.json');this.items=[];
  if(fs.existsSync(this.file)){
   const raw=JSON.parse(fs.readFileSync(this.file,'utf8'));
   if(!Array.isArray(raw)||raw.some(x=>!validId(x.id)||typeof x.file!=='string'||!path.isAbsolute(x.file)||!/\.pdf$/i.test(x.file)))throw Error('Invalid linked PDF catalog; restore linked-pdfs.json from backup.');
   this.items=raw;
  }
 }
 save(items){
  const tmp=this.file+'.'+randomUUID()+'.tmp';
  try{fs.writeFileSync(tmp,JSON.stringify(items,null,2),{flag:'wx'});fs.renameSync(tmp,this.file);this.items=items;}finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
 }
 async link(files){
  const items=this.items.slice();let added=0,skipped=0;
  for(const file of files){
   try{
    if(!/\.pdf$/i.test(file))throw Error('Not PDF');
    const real=await fsp.realpath(file);
    if(!/\.pdf$/i.test(real))throw Error('Not PDF');
    const h=await fsp.open(real,'r');
    try{const stat=await h.stat();const b=Buffer.alloc(5);if(!stat.isFile()||stat.size<5||(await h.read(b,0,5,0)).bytesRead!==5||b.toString()!=='%PDF-')throw Error('Not PDF');}finally{await h.close();}
    if(items.some(x=>process.platform==='win32'?x.file.toLowerCase()===real.toLowerCase():x.file===real))continue;
    items.push({id:randomUUID(),file:real});added++;
   }catch{skipped++;}
  }
  if(added)this.save(items);return {added,skipped};
 }
 clear(){this.save([]);}
 html(){
  const items=this.items.slice().sort((a,b)=>path.basename(a.file).localeCompare(path.basename(b.file)));
  const rows=items.map(x=>'<li><a href="/pdfs/reader.html?linked='+x.id+'&amp;name='+encodeURIComponent(path.basename(x.file))+'">'+esc(path.basename(x.file))+'</a> <small>'+ (fs.existsSync(x.file)?'Linked':'Original missing or drive disconnected')+'</small></li>').join('');
  return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Linked PDF library</title><style>body{font:17px system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1.5rem;background:#101815;color:#ebf0e8}a{color:#aaddb0}li{padding:.65rem 0;border-bottom:1px solid #39463d;overflow-wrap:anywhere}small{color:#bdc7bb;display:block}p{line-height:1.5}</style><h1>Linked PDF library</h1><p><a href="/index.html">Home</a></p><p>Use the Last Light menu to link PDFs or a folder, or clear the links. Originals stay where you put them. Reconnect the original drive if a file is unavailable. This list is saved in the portable Data folder.</p><p>'+items.length+' linked PDF(s)</p><ul>'+rows+'</ul></html>',{headers:{'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'",'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
 }
 async serve(id,request){
  if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
  const item=validId(id)&&this.items.find(x=>x.id===id);
  if(!item)return new Response('Unknown linked PDF',{status:404});
  let h;
  try{
   const real=await fsp.realpath(item.file);
   if(real!==item.file)throw Error('Original path changed');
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
module.exports={LinkedPdfs};
