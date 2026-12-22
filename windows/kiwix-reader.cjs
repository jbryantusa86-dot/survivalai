'use strict';
const fs=require('node:fs/promises');
const path=require('node:path');
const {realPath,samePath}=require('./portable-paths.cjs');
const net=require('node:net');
const {spawn}=require('node:child_process');
const {randomUUID}=require('node:crypto');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
function localUrl(port,root){return 'http://127.0.0.1:'+port+root+'/';}
function allowed(url,base,resource=false){
 try{
  const u=new URL(url),b=new URL(base);
  if(u.protocol==='http:'&&u.origin===b.origin&&!u.username&&!u.password&&u.pathname.startsWith(b.pathname))return true;
  return resource&&(u.protocol==='data:'||(u.protocol==='blob:'&&u.origin===b.origin));
 }catch{return false;}
}
function argsFor(port,root,file){
 if(!Number.isInteger(port)||port<1024||port>65535||!/^\/ll-[a-f0-9-]{36}$/.test(root)||!path.isAbsolute(file)||!/\.zim$/i.test(file))throw Error('Invalid local archive or server configuration');
 return ['--address=127.0.0.1','--port='+port,'--urlRootLocation='+root,'--blockexternal',file];
}
async function freePort(){
 const server=net.createServer();
 return new Promise((resolve,reject)=>{
  server.once('error',reject);
  server.listen(0,'127.0.0.1',()=>{const port=server.address().port;server.close(err=>err?reject(err):resolve(port));});
 });
}
async function verifyArchive(file){
 const real=await realPath(file);
 if(!samePath(real,file)||!/\.zim$/i.test(real))throw Error('Original archive path changed; relink it.');
 const h=await fs.open(real,'r');
 try{const s=await h.stat(),b=Buffer.alloc(80);
  if(!s.isFile()||s.size<80||(await h.read(b,0,80,0)).bytesRead!==80||b.readUInt32LE(0)!==0x044d495a)throw Error('Not a readable ZIM archive.');
 }finally{await h.close();}
 return real;
}
async function resolveEngine(resources){
 const dir=path.join(resources,'kiwix');
 let relative='kiwix-serve.exe';
 try{relative=(await fs.readFile(path.join(dir,'runtime-path.txt'),'utf8')).trim();}catch(e){if(e.code!=='ENOENT')throw e;}
 if(!relative||path.isAbsolute(relative)||relative.includes(':')||relative.split(/[\\/]/).some(p=>!p||p==='.'||p==='..')||path.basename(relative).toLowerCase()!=='kiwix-serve.exe')throw Error('Invalid bundled Kiwix path');
 const exe=path.join(dir,relative);
 return exe;
}
async function startReader(exe,file,{timeout=25000,signal}={}){
 signal?.throwIfAborted();
 const real=await verifyArchive(file);
 try{if(!(await fs.stat(exe)).isFile())throw Error('Missing executable');}catch{throw Error('Portable Kiwix engine missing. Extract the complete portable package again; see READ-ME.md.');}
 const port=await freePort(),root='/ll-'+randomUUID(),base=localUrl(port,root);
 const child=spawn(exe,argsFor(port,root,real),{cwd:path.dirname(exe),shell:false,windowsHide:true,stdio:['ignore','ignore','pipe']});
 let error=null,diagnostic='',stopped=false;
 child.on('error',e=>{error=e;});
 child.stderr.on('data',b=>{diagnostic=(diagnostic+b.toString()).slice(-1500);});
 const stop=()=>{if(!stopped){stopped=true;if(child.exitCode===null&&!child.killed)child.kill();}};
 process.once('exit',stop);
 child.once('close',()=>process.removeListener('exit',stop));
 try{
  const end=Date.now()+timeout;
  while(Date.now()<end){
   signal?.throwIfAborted();
   if(error)throw error;
   if(child.exitCode!==null||child.signalCode!==null)throw Error('Kiwix exited before opening the archive. '+diagnostic);
   try{
    const response=await fetch(base+'catalog/v2/entries',{redirect:'error',signal:signal?AbortSignal.any([signal,AbortSignal.timeout(900)]):AbortSignal.timeout(900)});
    const type=response.headers.get('content-type')||'';
    await response.body?.cancel();
    if(response.ok&&/xml|atom/i.test(type)&&child.exitCode===null&&!error)return {base,child,stop};
   }catch{}
   await pause(200);
  }
  throw Error('Kiwix could not open this archive in time. '+diagnostic);
 }catch(e){stop();throw e;}
}
module.exports={allowed,argsFor,localUrl,startReader,verifyArchive,resolveEngine};

