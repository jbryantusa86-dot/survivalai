'use strict';
const fs=require('node:fs/promises'),path=require('node:path'),os=require('node:os'),net=require('node:net');
const {randomBytes}=require('node:crypto'),{spawn}=require('node:child_process');
const {realPath,realPathSync,samePath,relativeInside}=require('./portable-paths.cjs');
const profiles={battery:{threads:2,context:2048},balanced:{threads:4,context:4096},performance:{threads:8,context:4096}};
function settings(profile){
 const p=profiles[profile]||profiles.balanced;
 return {threads:Math.max(1,Math.min(p.threads,os.availableParallelism())),context:p.context};
}
async function checkModel(file){
 const real=await realPath(file);
 if(!/\.gguf$/i.test(real))throw Error('Choose an instruction-tuned GGUF file.');
 const h=await fs.open(real,'r');try{const b=Buffer.alloc(8),stat=await h.stat();
 if(!stat.isFile()||stat.size<24||(await h.read(b,0,8,0)).bytesRead!==8||b.toString('ascii',0,4)!=='GGUF'||![2,3].includes(b.readUInt32LE(4)))throw Error('Invalid or unsupported GGUF header.');
 return {file:real,size:stat.size};
 }finally{await h.close();}
}
class ModelLink{
 constructor(data){this.root=realPathSync(path.dirname(data));this.file=path.join(data,'ai-model.json');}
 async select(file){
  const model=await checkModel(file),relative=relativeInside(this.root,model.file);
  const value={file:model.file,...(relative?{relative}:{})};
  const tmp=this.file+'.'+randomBytes(8).toString('hex')+'.tmp';
  try{await fs.writeFile(tmp,JSON.stringify(value,null,2),{flag:'wx'});await fs.rename(tmp,this.file);}finally{await fs.rm(tmp,{force:true});}
  return this.get();
 }
 async get(){
  try{
   const x=JSON.parse(await fs.readFile(this.file,'utf8'));
   if(typeof x.file!=='string'||!path.isAbsolute(x.file)||!/\.gguf$/i.test(x.file))throw Error('Invalid saved model path');
   let file=x.file;
   if(x.relative!==undefined){if(typeof x.relative!=='string'||path.isAbsolute(x.relative)||x.relative.includes(':')||x.relative.split(/[\\/]/).some(p=>!p||p==='.'||p==='..'))throw Error('Invalid portable model path');file=path.join(this.root,x.relative);}
   try{const model=await checkModel(file);if(!samePath(model.file,file))throw Error('Model path changed');return {...model,name:path.basename(file),available:true,portable:!!x.relative};}
   catch{return {name:path.basename(file),available:false,portable:!!x.relative};}
  }catch(e){if(e.code==='ENOENT')return null;throw e;}
 }
 async clear(){await fs.rm(this.file,{force:true});}
}
async function resolveRuntime(resources){
 const base=path.join(resources,'llama');
 const relative=(await fs.readFile(path.join(base,'runtime-path.txt'),'utf8')).trim();
 if(!relative||path.isAbsolute(relative)||relative.includes(':')||relative.split(/[\\/]/).some(p=>!p||p==='.'||p==='..')||path.basename(relative).toLowerCase()!=='llama-server.exe')throw Error('Invalid packaged AI runtime path.');
 const exe=path.join(base,relative);
 if(!(await fs.stat(exe)).isFile())throw Error('AI runtime missing. Extract the complete Windows package.');
 return exe;
}
async function port(){
 const server=net.createServer();
 return new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',()=>{const p=server.address().port;server.close(e=>e?reject(e):resolve(p));});});
}
function serverArgs(file,p,key,profile){
 if(!path.isAbsolute(file)||!/\.gguf$/i.test(file)||!Number.isInteger(p)||p<1024||p>65535||!/^[a-f0-9]{64}$/.test(key))throw Error('Invalid AI configuration');
 const s=settings(profile);
 return ['--model',file,'--host','127.0.0.1','--port',String(p),'--api-key',key,'--threads',String(s.threads),'--ctx-size',String(s.context),'--n-gpu-layers','0','--parallel','1'];
}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function waitForChildClose(closed,timeout=8000){
 let timer;
 try{await Promise.race([closed,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('AI engine did not shut down. Close and reopen Last Light.')),timeout);})]);}
 finally{clearTimeout(timer);}
}
class OfflineAI{
 constructor(resources,models){this.resources=resources;this.models=models;this.active=null;this.busy=false;this.cancelled=false;}
 stop(){this.cancelled=true;if(this.active){const a=this.active;a.controller.abort();if(a.child.exitCode===null&&a.child.signalCode===null&&!a.child.killed)a.child.kill();}}
 async ask(question,profile,sources){
  if(this.busy||this.active)throw Error('One answer at a time.');
  if(typeof question!=='string'||!question.trim()||question.length>1800)throw Error('Enter a question of up to 1800 characters.');
  if(!Object.hasOwn(profiles,profile))throw Error('Unknown performance profile.');
  const messages=require('./guide-grounding.cjs').prompt(question,sources);
  this.busy=true;this.cancelled=false;
  let child,closed;
  try{
   const model=await this.models.get();if(!model?.available)throw Error('Choose an available GGUF model first.');
   const exe=await resolveRuntime(this.resources),p=await port(),key=randomBytes(32).toString('hex');
   if(this.cancelled)throw Error('Cancelled.');
   const base='http://127.0.0.1:'+p,controller=new AbortController();
   const env={...process.env};for(const k of Object.keys(env))if(/^LLAMA_|^GGML_|^HF_TOKEN$|^HUGGING_FACE_HUB_TOKEN$/i.test(k))delete env[k];
   child=spawn(exe,serverArgs(model.file,p,key,profile),{cwd:path.dirname(exe),env,shell:false,windowsHide:true,stdio:['ignore','ignore','ignore']});
   closed=new Promise(resolve=>child.once('close',resolve));
   this.active={child,controller};let spawnError=null;
   child.on('error',e=>{spawnError=e;});
   const cleanup=()=>{if(child.exitCode===null&&!child.killed)child.kill();};process.once('exit',cleanup);child.once('close',()=>process.removeListener('exit',cleanup));
   const headers={Authorization:'Bearer '+key};
   let ready=false;const deadline=Date.now()+120000;
   while(Date.now()<deadline&&!controller.signal.aborted){
    if(spawnError)throw spawnError;if(child.exitCode!==null||child.signalCode!==null)throw Error('AI engine exited. Try a smaller compatible model.');
    try{const r=await fetch(base+'/health',{headers,signal:AbortSignal.any([controller.signal,AbortSignal.timeout(1500)]),redirect:'error'});if(r.ok){await r.arrayBuffer();ready=true;break;}await r.body?.cancel();}catch{}
    await delay(250);
   }
   if(!ready)throw Error(controller.signal.aborted?'Cancelled.':'Model startup timed out. Try a smaller model.');

   const r=await fetch(base+'/v1/chat/completions',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({messages,stream:false,max_tokens:384,temperature:0.2}),signal:AbortSignal.any([controller.signal,AbortSignal.timeout(240000)]),redirect:'error'});
   if(!r.ok){await r.body?.cancel();throw Error('Local inference failed (HTTP '+r.status+').');}
   const result=await r.json();const answer=result.choices?.[0]?.message?.content;
   if(typeof answer!=='string'||!answer.trim())throw Error('Model produced no visible answer.');
   return answer.slice(0,24000);
  }catch(e){if(this.cancelled)throw Error('Cancelled.');throw e;}
  finally{
   this.stop();
   try{if(closed)await waitForChildClose(closed);this.active=null;}
   finally{this.busy=false;}
  }
 }
}
function references(index,question){
 const words=[...new Set(String(question).toLowerCase().match(/[a-z0-9]{3,}/g)||[])].filter(w=>!['the','and','how','what','should','with','for','can','you','are','does','this','have','need'].includes(w)).slice(0,24);
 if(!words.length)return [];
 return (index.entries||[]).filter(e=>typeof e.file==='string'&&/^sections\/[a-z0-9-]+\.html$/i.test(e.file)&&typeof e.title==='string')
 .map(e=>{const title=e.title.toLowerCase(),hay=String(e.content||'').toLowerCase();return {e,score:words.reduce((n,w)=>n+(title.includes(w)?3:0)+(hay.includes(w)?1:0),0)};})
 .filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,5).map(({e})=>({title:e.title,href:'/'+e.file+(/^#[a-z0-9_-]+$/i.test(e.anchor||'')?e.anchor:'')}));
}
module.exports={ModelLink,OfflineAI,checkModel,resolveRuntime,serverArgs,references,settings,waitForChildClose};

